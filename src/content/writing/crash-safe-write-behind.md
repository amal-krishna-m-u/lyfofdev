---
title: "Redis for speed, Postgres for truth: building a crash-safe write-behind layer"
description: "We silently dropped 4,364 price ticks. No error, no alert, green dashboards. Here's the design where dropping is impossible by construction — built for a virtual match-day market, with two separate postscripts: what I'd change for this use case, and what I'd change for a fintech."
publishedAt: 2026-09-30
tags: ["Go", "Redis", "PostgreSQL", "Distributed Systems", "FTL"]
coverImage: "/images/blog/covers/write-behind.jpg"
coverAlt: "Ticker tape pouring into a bound ledger, a hot cache draining into the book of record"
crossposted: []
---

> Part 3 of a 4-part series on engineering FTL, a live football trading platform. Published with the client's permission. The production codebase is proprietary. A public skeleton of this component (`write-behind`) is in preparation.

This write-behind is for that product: a **virtual** match-day market. In-game currency, footballer shares, Redis on the hot path, Postgres out of the trade, a 100ms RENAME worker. Every choice below — dirty sets as pointers, last-write-wins hashes, crash recovery of orphan snapshots — is the right trade-off for that workload.

Two separate answers sit at the end of this post. [What I would do differently for this use case](#what-i-would-do-differently-for-this-use-case) is a second build of the same virtual market. [What I would do differently for a fintech](#what-i-would-do-differently-for-a-fintech) is the design I would take in if a fill were a legal event.

During a week of investigating "staging feels slow," we found a quietly horrifying line in an audit: **4,364 price ticks had been silently dropped** by our persistence layer. No error, no alert. The chart had gaps; the ledger had holes; the dashboards were green.

That number is why this post exists. The write-behind pattern — fast writes to a hot store, async persistence to the source of truth — is one of the oldest patterns in systems engineering, and the gap between "I have a background job that syncs to Postgres" and "I have a *crash-safe* write-behind layer" is exactly where those 4,364 ticks fell.

## The architecture

Every trade runs as an atomic Redis Lua script (part 1 of this series) and touches three kinds of state: **instruments** (price, net shares), **wallets** (balance), and **positions** (shares, avg price). After mutating any of them, the script does one more thing:

```lua
redis.call('SADD', 'dirty:instruments', instrument_id)
redis.call('SADD', 'dirty:wallets', user_id)
redis.call('SADD', 'dirty:positions', user_id .. ':' .. instrument_id)
```

That's the entire durability contract of the hot path: mark it dirty, return, charge on. Postgres never appears in the trade path. A background **flusher** worker ticks every 100ms and drains the dirty sets into Postgres, which is the source of truth.

Why not write to Postgres synchronously and cache reads in Redis? Because then Postgres is in your trade path under contention, and you're back to the locking problem we built the Lua engine to avoid. Why not make Redis the source of truth? Because Redis persistence (AOF/RDB) is close-but-not-transactional, and a money ledger deserves a database whose default answer to "did it commit?" is unambiguous. The two-tier design gives each store the job it's good at.

The hard part — the part that dropped our ticks — is the seam between the two.

## Take 1: drain the set, lose the writes

The naive flusher reads `SMEMBERS dirty:instruments`, writes each member to Postgres, then deletes the set. Three separate failure modes, each one a silent data-loss story:

1. **Writes land in the set while you're draining.** Read members → drain → `DEL` the set → you just deleted IDs that arrived mid-drain.
2. **Crash between read and drain.** The in-flight members exist nowhere.
3. **Partial Postgres failure.** If row 3 of 50 fails and you've already deleted the set, rows 3–50 are gone.

## The fix: RENAME is the whole trick

<figure>
<img src="/images/blog/write-behind-rename.svg" alt="Write-behind: live set renamed to a snapshot, drained by the flusher into Postgres" />
<figcaption>The rename is the only atomic step. Writers never wait for the flush.</figcaption>
</figure>

Our flusher never drains the live set. Instead, each tick does:

```
RENAME dirty:instruments  dirty:instruments:flushing:<timestamp>
```

`RENAME` is **atomic** in Redis. In one instant, the live set becomes the snapshot, and — this is the part to internalize — *any writes that land after the rename go into a brand-new live set that this cycle will never touch*. Writers were never paused, never blocked, never told to wait. There is no window in which a trade's dirty-mark can be lost to the flush cycle, because the rename is a single atomic operation and the writer's `SADD` is a single atomic operation, serialized by Redis's single-threaded command execution.

Then the flusher drains the *snapshot* at its leisure:

```go
snapKey := fmt.Sprintf("%s:flushing:%d", liveKey, time.Now().UnixNano())
f.rdb.Rename(ctx, liveKey, snapKey)
members := f.rdb.SMembers(ctx, snapKey)
// ... drain members into Postgres ...
defer f.rdb.Del(ctx, snapKey)
```

(An empty live set makes `RENAME` fail with "no such key" — that's the normal no-work case, not an error.)

## Every failure mode, explicitly owned

A crash-safe layer isn't one that fails less; it's one that has *decided in advance* what each failure means:

| Failure | Behavior | Data loss? |
|---|---|---|
| Writer crashes after trade, before flush | Trade lives only in Redis; flusher drains it next tick | None (Redis up) |
| Flusher crashes **before** rename | Live set untouched, next tick picks it up | None |
| Flusher crashes **between** rename and drain | Snapshot key orphaned in Redis | None — see recovery below |
| Postgres row write fails | ID re-`SADD`ed into the live set; retried next tick | None |
| Postgres commit fails at tx end | **All** members re-queued, not just marked-failed ones | None |
| Malformed row (e.g. unparseable balance) | Dropped, loudly logged | Accepted — retrying a malformed row forever is worse |

That third row was our 4,364-tick lesson in a previous incarnation. The recovery mechanism is the most elegant four lines in the codebase:

```go
// RecoverOrphanSnapshots runs at startup, before the first flush tick.
keys, _ := f.rdb.Scan(ctx, cursor, live+":flushing:*", 100)
for _, k := range keys {
    f.rdb.SUnionStore(ctx, live, live, k) // merge orphan back into live set
    f.rdb.Del(ctx, k)
}
```

If the flusher died mid-drain, its snapshot keys are still sitting in Redis. At startup we scan for any `*:flushing:*` keys and union them back into the live set before flushing resumes. Every orphaned ID gets drained by the next tick. The crash cost a restart, not data.

One subtlety worth stealing: the **commit-failure requeue** re-queues *all* members, not just the ones whose individual `Exec` failed. If `tx.Commit` fails, every row in the transaction is uncommitted — re-queueing only the per-row failures would silently drop the rest. This bug is extremely easy to write and produces exactly the kind of gap that surfaces six weeks later as "why does this one user's balance disagree with the audit log?"

## Why sets, not streams or queues?

The obvious objection: "isn't this a job for Kafka / Redis Streams / a queue?" For this workload, sets are the right primitive, deliberately:

- **Sets deduplicate.** A user trading 40 times in one tick window adds one entry. The flusher reads the *current* state from Redis hashes anyway — the dirty set isn't a queue of events, it's a queue of *keys to re-read*. Coalescing by key is the whole win: the flush cost is bounded by state size, not event volume.
- **Event-ordering doesn't matter.** Each flush writes the latest value of a key (`UPDATE wallets SET balance = $1`). There's no sequence to preserve; there's only "what is the balance now."
- **At-most-once delivery of events is fine, because delivery is of keys, and the value lives in Redis until drained.** The danger window is only "Redis dies before flush" — for which we keep an append-only trade journal in Postgres and can replay recovery from ledger snapshots in 30–60s.

Streams would give us history and consumption groups we don't need, at the cost of trimming, consumer groups, and backpressure machinery — for a problem (coalescing) that sets solve for free.

## Bonus: piggyback the decay

The flusher's tick loop also drives **AMM impact decay** — every N ticks, each instrument's `permanent_impact` field shrinks by a fixed rate so an old whale trade's price footprint fades over hours instead of warping the chart forever. The decayed value is re-`SADD`ed into `dirty:instruments`, so persistence rides the same cycle. One worker, two jobs, both periodic — cheap and predictable.

One detail that sounds paranoid until you meet it: the Go decay and the Lua accumulation round `permanent_impact` with the *same* formula (`floor(x*10000+0.5)/10000`), or repeated decay cycles drift by one rounding ULP and the two writers fight forever. Two components writing the same field must agree on rounding *exactly*, not approximately.

## The mental model

If you remember one thing: **the dirty set is not data, it's a pointer.** The data always lives in Redis hashes until the moment it's successfully copied into Postgres. Every design decision above — atomic rename, orphan recovery, re-queue-on-failure — falls out of that one commitment. The moment you start putting data *in* the dirty structure, you've built a queue with a durability problem.

## What I would do differently for this use case

This section is a second build of the same product: virtual currency, Redis dirty sets, a 100ms RENAME flusher, Postgres as hydrate source. Preparing a public skeleton of this component (`write-behind`) forced a re-read of every line. The production FTL code stays with the client. The rename closed the writer/flusher race that orphaned those 4,364 ticks. It did not close Redis death. Re-reading found four things I'd change on this workload:

**Sets are the right primitive for keys. They are not a tick tape.** A user trading 40 times in one window still adds one dirty wallet; the flusher reads the current hash; last-write-wins `UPDATE` is "balance now." That coalescing is the whole win for wallets, positions, and the live instrument, and it is why the sets section above stays. It cannot persist intermediate prices. Part 4's reconnect replay walks `price_ticks`; that walk is only honest if a tape exists. I would keep the dirty sets, the RENAME, and the LWW hashes for snapshots, and add a Redis list or stream for **price ticks** — `RPUSH` or `XADD` inside the same Lua script as the mutation. This flusher batch-inserts `price_ticks`, then trims. Two channels, one worker. Sets for keys. Ticks are events.

**The published orphan recovery is one `Scan` with the error discarded.** Four lines: `Scan(..., COUNT 100)`, `keys, _ :=`, `SUnionStore`, `Del`. Redis `SCAN` is a cursor; one call is not the keyspace. If production loops, this post does not show it. I would loop until the cursor is 0, fail the boot if `Scan` / `SUnionStore` / `Del` errors, and recover all three prefixes — instruments, wallets, positions — matching the comment's `*:flushing:*`. Recovery is a gate, not a log line. The flusher does not tick until it has finished.

**Fence the worker so only one tick is in flight.** Two processes both `RENAME`-ing, decaying, and `Del`-ing the same snapshot is a fair hazard from "ticks every 100ms" plus "drain at leisure"; it is not a documented production bug, and I would close it anyway. A Redis lease (`SET NX EX`) so only one flusher holds the tick; **one tick in flight** if drain exceeds 100ms; `Del` the snapshot only after every member is committed or re-queued — not `defer Del` on panic. Optional, on the hashes: a `ver` field and `UPDATE … WHERE ver < $v` so a late snapshot cannot overwrite a newer row.

**The Redis-dies window is still open, and a poison row is still a drop.** Same move as the Lua postscript: pin the working set — hashes, dirty sets, journal stream — `noeviction`, and `WAIT` 1 after the script returns. Then the part-3 work. I cannot point to a writer, a schema, or an ordering against Lua for the "append-only trade journal" the body mentions in one sentence. Second build: `XADD` or `RPUSH` inside the same Lua script as the fill, drained by this flusher into Postgres. If Redis dies, freeze trading (part 1 already has `frozen`), hydrate from Postgres, finish SCAN, then unfreeze. A malformed row is not "Accepted": `SADD` it to `dirty:…:dead`, emit a metric, page. Decay belongs in one atomic Redis unit — `HSET` + the same rounding formula + `SADD` — and I would skip decay if flush is behind. **Dirty-marks cannot be lost to the flush cycle; fills can still be lost to Redis.**

The pattern across the four: **we closed the drain/`DEL` hole; we did not close Redis death or poison rows.** RENAME versus drain-then-`DEL`, re-queue-**all** on `tx.Commit` failure, the dirty set as a pointer, and the shared decay rounding formula stay.

## What I would do differently for a fintech

This section assumes a reported fill is a legal event. A senior architect reading the FTL design will mark five places where the same shape, pointed at real money, would fail a Tier-1 bar. Those marks are correct. The trade-offs were reasonable for the virtual market. This is the cash-venue design.

### 1. The window is the architecture

The FTL hot path is mark-dirty-return: the Lua script mutates Redis, `SADD`s the dirty set, and returns. The flusher copies hashes 100ms later. For FTL that is the right split. A lost in-game fill is a support ticket, and RENAME plus orphan recovery made the window small and recoverable.

The window is still the architecture. Mark-dirty-return means the client can hold a fill the ledger never sees. Coalesced `UPDATE` is not a ledger. Redis is what the game believes. I cannot point to a writer that appends the event before the 200.

What I would do: no `200` until durable media — a ledger insert or a local fsync. Redis stays the matcher and the read cache. I would not put Postgres on FTL's trade path.

### 2. Coalesced `UPDATE` is a cache replica, not a book

For FTL, forty fills in a tick window add one dirty key and we write `UPDATE wallets SET balance = $1`. That is correct for "what is the balance now." A legal ledger is append-only events with identity. Each fill is a row you can point at. Balances are a projection of those events. Idempotency is a unique event id, not a set of keys the flusher might coalesce.

What I would do: append the fill. Derive the balance. Redis may still hold the hot projection. It does not define it.

### 3. One commit log

The title says "Postgres for truth." The product believes Redis. During the day every balance the user can see is a hash. After Redis death, unflushed fills un-happen: the user saw 200, the hydrate source never got the row. Postgres is the hydrate source. Redis is what the game believes.

What I would do: one commit log. Rebuild the cache from the ledger; freeze until caught up; never replay snapshots over a store that might be ahead.

### 4. Quarantine, do not write off

The table marks a malformed row as "Dropped, loudly logged" / "Accepted — retrying a malformed row forever is worse." For FTL I would dead-letter (`dirty:…:dead`) and keep the game up. For cash, an unparseable balance is a P0 stuck key. Cash cannot leave that account live with a wrong book.

What I would do: quarantine the key, stop posting to it, page until a human posts a correcting event. Do not write the row off.

### 5. One posting moves wallet, position, and trade capture together

Three independent dirty sets can persist a mark without a debit — the instrument flushed, the wallet still sitting in a snapshot, or the reverse. Decay, the leaderboard, and the WebSocket plant are downstream consumers of the fill event, not hitchhikers on the durability worker.

I cannot point to the line that appends the event before the 200. That is the cash design: the journal **is** the hot path. Wallet, position, and trade capture commit together. Then the flusher is a projector, not the durability story.

What I would do: one posting, one commit, then fan out.

### The two designs, side by side

| Decision | FTL (virtual, match-day) | Cash venue |
|---|---|---|
| Durability | Redis Lua first; 100ms write-behind | Ledger/WAL commit before `200 OK` |
| What Postgres stores | Coalesced snapshots (`UPDATE` current hashes) | Append-only events; balances are a projection |
| Tick / fill history | Second-build tape in Lua for `price_ticks`; sets for snapshots | Trade-capture and MD journals as sequences |
| Redis-dies window | Named; `WAIT` 1 + `noeviction` + freeze-on-hydrate; not "impossible" | Closed: no ack before durable media |
| Malformed row | Dead-letter + page | Quarantine the key; P0 |
| Source of truth | Redis is live; Postgres is replica + hydrate source | One commit log; Redis is cache/matcher |

This is a high-performance write-behind for a virtual market where the match-day spike *is* the product. The same seam, with a ledger commit before 200, append-only events, one commit log, quarantine for poison rows, and one posting per fill, is what I would take into a cash venue.

I'm open to backend/Go roles in fintech — state reconciliation between a hot and a durable store is my favorite kind of problem. [LinkedIn](https://www.linkedin.com/in/amal-krishna-m-u)

## Resources

- Series: [Part 1 — atomic trades](/writing/atomic-trades-redis-lua/) · [Part 2 — WebSocket fan-out](/writing/websocket-fanout-50k-users/) · [Part 4 — margin engine](/writing/margin-engine-offline-replay/)
- Studio: [xpar.in](https://xpar.in)
- Code: a public `write-behind` repo is in preparation. The production FTL source is proprietary, so it is not linked here.

*Next, the final part: the margin engine — what happens when a leveraged position should have been liquidated while its owner's phone was in their pocket.*
