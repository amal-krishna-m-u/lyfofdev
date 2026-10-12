---
title: "0.5ms atomic trades with zero distributed locks: building an AMM inside Redis Lua"
description: "Every trade touches a wallet, a position, a price, and a leaderboard. Four ways to be half-done. We used zero locks to make that impossible — built for a virtual match-day market, with two separate postscripts: what I'd change for this use case, and what I'd change for a fintech."
publishedAt: 2026-09-16
tags: ["Go", "Redis", "System Design", "Fintech", "FTL"]
coverImage: "/images/blog/covers/atomic-trades.jpg"
coverAlt: "A football match on a screen while a trade key lights on the keyboard"
crossposted: []
---

> This post is part 1 of a 4-part series on engineering FTL, a live football trading platform where players trade virtual shares of World Cup 2026 footballers with prices driven by real match data. Published with the client's permission. The production codebase is proprietary. A public skeleton of this component (`redismm`) is in preparation.

This engine is for that product: a **virtual** match-day market. In-game currency, footballer shares, a live crowd hitting the same instrument. Every choice below — Lua as the lock, Postgres out of the hot path, floats rounded at the boundary — is the right trade-off for that workload.

Two separate answers sit at the end of this post. [What I would do differently for this use case](#what-i-would-do-differently-for-this-use-case) is a second build of the same virtual market. [What I would do differently for a fintech](#what-i-would-do-differently-for-a-fintech) is the design I would take in if a fill were a legal event.

Every trade on a market has to do five things at once: check the buyer's balance, debit it, update their position, move the price, and update the leaderboard. If any two of those can interleave from two concurrent requests, you can double-spend. If the process dies between them, you can debit a wallet and never fill the order.

The textbook answers are a Postgres transaction with `SELECT ... FOR UPDATE`, or a distributed lock. Both work. Both make your trade path pay the latency of a network round trip to a disk-backed system under contention — and on a live-match day, every position on the pitch trades against the *same instrument*, so contention isn't the exception, it's the shape of the workload.

We took a different route: **the entire trade — validation, pricing, debit, position, leaderboard, even the price broadcast — is one Redis Lua script.** Redis executes Lua scripts single-threaded and atomically. No lock exists in our trade path, because the execution model *is* the lock.

## The market maker: a linear bonding curve

FTL isn't an order book — there's no counterparty waiting on the other side. It's an automated market maker (AMM) with a linear bonding curve:

```
price = basePrice + k × netSharesSold
```

Buy and the price slides up the curve; sell and it slides back down. `k` controls liquidity: high `k` means prices move sharply on small trades. The nice property of a linear curve is that fills have a **closed form**. Buying `q` shares when `net` shares are outstanding costs an arithmetic series:

<figure>
<img src="/images/blog/atomic-trades-curve.svg" alt="Linear bonding curve: price equals basePrice plus k times net shares sold" />
<figcaption>Price is a straight line in net shares. The fill cost is the area under the segment, which has a closed form.</figcaption>
</figure>

```go
// internal/amm/amm.go
func ComputeTotalCost(basePrice, k float64, netSharesSold, quantity int) float64 {
    n := float64(quantity)
    net := float64(netSharesSold)
    total := n*basePrice + k*(n*net+n*(n+1)/2)
    return math.Round(total*100) / 100
}
```

No loop over shares, no partial-fill bookkeeping. One multiplication, one division, done — which matters when this runs inside a script whose entire execution budget is sub-millisecond.

## One script, thirteen keys

<figure>
<img src="/images/blog/atomic-trades-flow.svg" alt="Trade flow: client request, SET NX claim, one atomic Lua script, then PUBLISH and dirty sets" />
<figcaption>Every trade is one atomic script. Duplicates short-circuit at the claim and get the cached response.</figcaption>
</figure>

Here's the actual shape of `trade_execute.lua` (trimmed to the parts that matter):

```lua
-- KEYS: instrument hash, wallet hash, position hash,
--       2 leaderboard zsets, 3 dirty sets for the flusher,
--       per-user PnL hash, idempotency key, trade-stats hash

-- 1. Idempotency claim — before anything else
local claimed = redis.call('SET', idem_key, '1', 'NX', 'EX', 86400)
if not claimed then
    -- duplicate request: replay the cached response
    local cached = redis.call('GET', 'idem_result:' .. crid)
    if cached then
        local decoded = cjson.decode(cached)
        decoded.replayed = true
        return cjson.encode(decoded)
    end
    return cjson.encode({status = "duplicate", replayed = true})
end

-- 2. Validate: quantity, limit price, slippage tolerance, balance
-- 3. Compute fill via the arithmetic series
-- 4. HSET wallet balance, position shares/avg_price, instrument net_shares
-- 5. ZINCRBY leaderboard by the PnL delta
-- 6. PUBLISH the new price to the pub/sub channel
-- 7. SADD the touched entities into dirty sets for async persistence
-- 8. Cache the full JSON response and return it
```

Because Redis runs scripts atomically, there is **no window** between "check balance" and "debit balance" where another request can squeeze in. The worst-case interleaving is impossible by construction. Our execution budget for the full script is 0.1–0.5ms; end-to-end trade latency including HTTP is sub-5ms.

## Idempotency: the part everyone gets subtly wrong

A client on a flaky 4G connection sends a buy, times out waiting for the response, and retries. Now you have two identical trade requests. The first one filled. The second one must not double-debit — but it also shouldn't return an error, because from the client's view the trade succeeded.

The standard answer is "check if we've seen this request ID before." That answer has a race: two concurrent duplicates can *both* pass the check before either records itself. The fix everyone reaches for is `SET NX`, but `SET NX` alone answers the wrong question — it tells you "you're the duplicate," not "here's what the original returned."

So we pair the claim with a **response cache**:

1. `SET idem:{user}:{clientRequestId} 1 NX EX 86400` — first request wins the claim.
2. Every successful execution caches its full JSON response at `idem_result:{clientRequestId}` (24h TTL).
3. A duplicate gets the cached response with `replayed: true` injected — the *exact same payload* the original caller saw.

That last detail matters more than it looks. The Go handler checks `replayed` and skips the non-idempotent side effects — XP awards, notifications, activity feed — so a retry can't farm engagement rewards by hammering the retry button. And because the idem key embeds the userId, a stolen or guessed `clientRequestId` can't retrieve another user's cached result.

We still keep a Postgres composite index on `(client_request_id, created_at)` as a last-line defense for the rare case where Redis is down or the 24h TTL has elapsed. Defense in depth, but the Lua script is the authoritative idempotency boundary.

## The leaderboard trap

This one took us a bug report to figure out properly. A user's leaderboard score is their total unrealized PnL *across all positions*. When they trade instrument A, the naive implementation does:

```
ZINCRBY leaderboard <new pnl of A> <user>
```

Wrong — that replaces A's contribution but the score is a *sum*, so you've just double-counted every other position they hold. The correct unit of update is the **delta**:

```lua
local old_pnl = redis.call('HGET', user_pnl_key, instrument_id) or 0
local delta = new_position_pnl - old_pnl
redis.call('HSET', user_pnl_key, instrument_id, new_position_pnl)
if delta ~= 0 then
    redis.call('ZINCRBY', lb_overall, delta, user_id)
end
```

A per-user hash tracks each instrument's PnL contribution; every trade applies the diff to the zsets. And this lives *inside* the same atomic script as the trade, so a fill and its leaderboard movement can never diverge — no "trade succeeded but leaderboard lost the update" class of bug.

There's an operational contract hidden here: the hash must be hydrated before a user's first trade. If it isn't, the delta computes as `new_pnl - 0`, which silently inflates the score. We enforce that in the Go service (`EnsureLeaderboardState`) — when your correctness depends on a precondition, write the enforcer next to the code that needs it.

## Things we got wrong (so you don't have to)

**Rounding drift.** We round money to 2 decimal places with `math.floor(x*100+0.5)/100` — and it has to be the *same* function everywhere. Our first `avg_price` update multiplied `quantity × fill_price`, but `fill_price` is a rounded value, so `quantity × fill_price ≠ total_cost` by a paisa now and then. The VWAP numerator drifted from the actual debit. The fix was to compute averages from `total_cost` directly and treat the rounded fill price as display-only. In money code, there is exactly one source of truth per quantity, and it's not the formatted one.

**Lua floats.** Lua 5.1 numbers are doubles — fine for our price magnitudes, but we never compare computed floats for equality, only within epsilon, and we round at every boundary. If we ever needed integer paisa math, we'd do it in the response layer, not by hoping a double behaves.

**Script size.** Lua scripts are cached by hash; a 375-line script with an argument-layout contract of 13 positional KEYS is a real API. We froze the key positions (retired slots stay as empty placeholders) because changing them is a deploy-ordering nightmare across replicas. If we did it again, we'd consider RedisACL + smaller scripts — but atomicity requirements would have won anyway.

**The freeze flag.** During full-time liquidation we set `HSET instrument:<id> frozen 1` so no trades land while the Postgres-side closeout is enumerating positions. Our first version didn't have this, and a trade could slip in after the snapshot was taken. The freeze is cleared when the post-match handler finishes — and if it crashes, operators clear it manually. Boring beats clever.

## Load-testing it: the bots are the market

An AMM with no users is a price that never moves. To test throughput *and* market behavior, we run an in-process bot engine (`internal/bot/`) — goroutines with trading personas and per-strategy evaluators, safety-limited, hydrating their state through a `sync.Map`. The same bots serve two purposes: they're the liquidity that makes charts look alive in a quiet market, and they're the load generator we point at the trade path. Kubernetes-style chaos testing, except the chaos is a few hundred bot traders all reacting to a recorded goal at the same moment.

## What this buys us at 50K users

- **Zero locks in the hot path.** Contention doesn't exist at the data-structure level; Redis serializes scripts for you.
- **Idempotency with replay**, at the boundary where retries actually arrive.
- **Atomic leaderboard + broadcast**: the price update your phone receives was published by the same script that debited the wallet — no eventual-consistency window where chart and wallet disagree.
- **Postgres stays out of the hot path entirely.** It's the ledger, filled in asynchronously by a write-behind flusher — which is exactly what part 3 of this series is about.

## What I would do differently for this use case

This section is a second build of the same product: virtual currency, Redis Lua, write-behind Postgres. Preparing a public skeleton of this engine (`redismm`) forced a re-read of every line. The production FTL code stays with the client. Re-reading with fresh eyes found three things I'd gotten wrong on this workload:

**The Lua hot path looped per-share while Go had the closed form.** The script computed fills with `for i = 1, quantity` — O(quantity) *on Redis's single thread*, inside the atomic script. Every share of a big order was a turn of the one crank that also processes every other trade on the platform. The closed-form arithmetic series (already sitting in `amm.go` for display!) replaced it — O(1) regardless of order size, with a property test proving the closed form equals the loop for randomized inputs.

**Business rejections held the idempotency claim for nothing.** A rejected trade (slippage, insufficient balance) mutated nothing — but it kept the `SET NX` claim for 24 hours *without caching the error response*. So a retried request hit the duplicate branch, found no cached result, and got `{status: "duplicate"}` — the actual rejection reason was gone forever. The fix: claims protect effects; effect-free paths release. Rejections now `DEL` the claim, so a retry gets the real outcome (or fills once the user fixes state).

**A missing wallet minted money.** The script seeded any absent wallet with a default balance — meaning a typo'd user ID got a free wallet, silently, inside the hot path. Wallet creation became an explicit, audited `SeedWallet` call; the trade path returns an error instead.

The pattern across all three: **consequences that are invisible at 100 users and page-one-of-the-postmortem at 100K.** Writing the library with "a stranger will read this" eyes found what a year of "it works in production" didn't.

I would also pin the idempotency keys against eviction — `idem:*` on a Redis DB (or instance) with `maxmemory-policy noeviction`, never sharing that index with cache keys the flusher can squeeze — and `WAIT` one replica before returning 200. That keeps the 0.5ms path and shrinks the crash window. It is still a game-scale durability story.

## What I would do differently for a fintech

This section assumes a reported fill is a legal event. A senior architect reading the FTL design will mark five places where the same shape, pointed at real money, would fail a Tier-1 bar. Those marks are correct. The trade-offs were reasonable for the virtual market. This is the cash-venue design.

### 1. Durability before the 200 OK

The write-behind flusher is why the hot path stays at 0.5ms. The Lua script mutates Redis, `SADD`s dirty sets, and returns. Postgres is filled in asynchronously. That is the right split for FTL: a lost in-game fill is a support ticket, and part 3 of this series is how we made the Redis-to-Postgres window small and recoverable.

The window is still a window. If Redis crashes, loses power, or split-brains between the script's return and the flusher's commit, the user already saw a successful trade the durable ledger never recorded. In a cash venue, money movement is durable — ACID-committed — before the client gets a `200 OK`. An in-memory store as the authoritative source of truth for a financial transaction is an unacceptable risk.

What I would do: make the ledger the commit point. Execute the match, append the fill to a WAL or insert the Postgres row on the same synchronous path, *then* return 200 and fan out the price. Redis stays the matching accelerator and the read cache. Redis AOF/RDB is close; a money ledger needs a store whose default answer to "did this commit?" is unambiguous.

A middle ground I would consider for a high-volume venue: a local disk WAL on the matching box, fsynced, with Redis as a replica of that log. The client still waits on durable media. They wait on a local fsync, which is a different latency class from a contended Postgres round trip.

### 2. Integer money, always

Lua 5.1 numbers are IEEE doubles. We round to two decimals at every boundary, never compare computed floats for equality, and keep a single source of truth per quantity — the `total_cost`, not the displayed fill price. That is enough for virtual shares at paisa resolution. Over millions of cash fills, rounding residue becomes an accounting discrepancy. `0.1 + 0.2 === 0.30000000000000004` is a cliché because it is true, and aggressive rounding still accumulates.

Financial systems store money as integers of the smallest unit (paisa, cents: $10.50 as `1050`) or as arbitrary-precision decimals (`numeric` in Postgres). Lua 5.1 has no integer type; Redis's embedded Lua is still 5.1, so the script cannot do strict integer math natively.

What I would do: move the arithmetic into Go on `int64` minor units, or a decimal library. Redis holds state. The ledger column is `numeric`. Display rounding happens at the edge, once.

### 3. A smaller atomic unit

`trade_execute.lua` is 375 lines and thirteen positional keys: validation, pricing, wallet, position, two leaderboards, dirty sets, PnL hash, idempotency, stats, pub/sub. Redis is single-threaded. While that script runs, **the entire instance stops processing every other command**. A bug, an unexpected heavy access, or a slow path in the leaderboard delta stalls the exchange. Debugging and unit-testing 375 lines of Lua inside Redis is also a much worse developer loop than ordinary Go.

For FTL the closed-form fill keeps the script O(1), and putting the leaderboard inside the same atomic unit means a fill and its rank can never diverge. That coupling is a feature of a game. It is also a blast radius.

What I would do: shrink the atomic unit to match + wallet + position — a tiny Lua script, a Redis module, or a Go process with a single-writer thread. Leaderboard, XP, activity feed, and broadcast become consumers of the fill event. The money path is ordinary, testable application code sitting on a ledger transaction. Redis Lua is a concurrency primitive. It is a poor application server.

### 4. A shard plan from day one

Zero locks works because every trade is serialized on one Redis thread. At 0.5ms the theoretical ceiling is 2,000 trades per second on that core; background work and network make the real ceiling lower. The script also touches global state — the overall leaderboard and the user's wallet — so splitting instruments across Redis nodes breaks the atomic wallet: a user buying A on node 1 and B on node 2 at the same moment can overdraw. The architecture spends its scale budget in one place, on purpose.

That ceiling is plenty for a match-day virtual market. A cash venue needs the sharding story in the first design review.

What I would do: partition the matching core by instrument (books are independent), keep balances on a wallet service that *reserves* funds before the match, or pin a user's entire book to one shard. FTL spends the single-thread budget across the whole market. A fintech design spends it only inside one instrument's matching core.

### 5. Idempotency in the ledger

We claim with `SET NX` and cache the JSON response for 24 hours. That is the path retries actually hit, and it is the right fast path for FTL. Redis under memory pressure can evict those keys (`allkeys-lru` and friends). After eviction, a retry looks like a first request: the claim succeeds, the user is filled twice.

We already keep a Postgres unique index on `(client_request_id, created_at)` as defense in depth for Redis-down and TTL-elapsed. For cash, that row *is* the idempotency record.

What I would do: unique constraint on client request id in the durable ledger; return the stored fill on conflict. The Redis cache can still replay in microseconds. It is a cache. Financial idempotency is verified against the ledger, not against a volatile, expirable key.

### The two designs, side by side

| Decision | FTL (virtual, match-day) | Cash venue |
|---|---|---|
| Durability | Redis first, Postgres write-behind | Ledger commit before `200 OK` |
| Money | Doubles, round at every boundary | `int64` minor units / `numeric` |
| Atomic unit | 375-line Lua: trade + leaderboard + pub/sub | Match + wallet + position |
| Scale | One Redis thread, ~2k TPS ceiling | Shard by instrument, reserved balances |
| Idempotency | `SET NX` + 24h cache; PG unique as backup | Ledger unique constraint is the record |

This is a high-performance engine for a virtual market where the match-day spike *is* the product. The same shape, with a synchronous ledger, integer money, a smaller atomic unit, a shard plan, and durable idempotency, is what I would take into a cash venue.

I'm open to backend/Go roles in fintech — if your team wrestles with atomic trading paths, I'd love to talk. [LinkedIn](https://www.linkedin.com/in/amal-krishna-m-u)

## Resources

- Series: [Part 2 — WebSocket fan-out](/writing/websocket-fanout-50k-users/) · [Part 3 — write-behind](/writing/crash-safe-write-behind/) · [Part 4 — margin engine](/writing/margin-engine-offline-replay/)
- Studio: [xpar.in](https://xpar.in)
- Code: a public `redismm` repo is in preparation. The production FTL source is proprietary, so it is not linked here.

*Next in the series: streaming those price updates to 50K WebSocket clients over a 95-byte wire budget — on a $200/month infra budget.*
