---
title: "Streaming live prices to 50K users on a $200/month budget"
description: "Staging was burning ₹1,234/day while every dashboard looked healthy. Designing a WebSocket fan-out layer for 50K concurrent users when every byte is a line item."
publishedAt: 2026-09-23
tags: ["Go", "WebSockets", "System Design", "Low Latency", "FTL"]
coverImage: "/images/blog/covers/ws-fanout.jpg"
coverAlt: "A stadium of phone screens lighting at once as a price tick fans out"
crossposted: []
---

> Part 2 of a 4-part series on engineering FTL, a live football trading platform. Published with the client's permission. The production codebase is proprietary. A public skeleton of this component (`ws-fanout`) is in preparation.

One morning during tournament prep, staging was burning **₹1,234/day** — roughly 8× its budget — while every dashboard looked healthy. The culprit was subtle: our Container App was in *multiple-revisions* mode, so every nightly scale-down/up cycle (`az containerapp update`) created a new revision without deactivating the old one. Nine revisions, each keeping its minimum replicas warm — ten always-on vCPUs for nobody. We caught it in a cost audit, and the fix was one line of az-cli plus a revision-mode switch.

I tell that story first because it frames everything below: at this budget, **every byte and every millisecond is a line item**. The question this post answers is: how do you design a WebSocket fan-out layer for 50K concurrent users when your total infrastructure budget is a $200/month Azure credit?

## Start with the wire budget

The biggest cost in real-time systems isn't CPU — it's bandwidth. So we started from bytes, not code. The price update payload:

```go
type PriceUpdate struct {
    InstrumentIdx uint16  `msgpack:"i"` // compact instrument index
    Price         float64 `msgpack:"p"` // current price
    Source        uint8   `msgpack:"s"` // live / trade / postmatch / replay
}
```

Three fields, msgpack-encoded to **~21 bytes**. Two tricks make it that small:

**1. The uint16 instrument index.** Sending the instrument UUID costs 36 bytes. Instead, every instrument gets a `uint16` index at registration; a Redis hash (`instrument_idx`) maps UUID → idx, and clients resolve it once at connect. 2 bytes instead of 36, on every message, to every client, forever.

**2. Single-byte tags.** msgpack field names repeat on the wire. One-character names (`i`, `p`, `s`) cost 1 byte each instead of 5–10. A `uint8` source code instead of a string enum.

Then we budget the *true* wire cost, which includes the stuff nobody puts in the slide deck:

```
msgpack payload          ~21 B
WebSocket frame + TLS + TCP/IP + alignment   ~70 B
─────────────────────────────────────────────
total per broadcast      ~95 B
```

At 50K users × 10 subscriptions each, that 95-byte number is the input to every bandwidth and egress decision we make. Which is why this exists:

```go
// hub_test.go
func TestPriceUpdateWireSize(t *testing.T) {
    data, _ := msgpack.Marshal(PriceUpdate{InstrumentIdx: 1, Price: 12.34})
    if len(data) > 25 {
        t.Fatalf("wire budget blown: %d bytes", len(data))
    }
}
```

**A regression test on wire size.** Anyone can add a field to a struct; the test makes adding a *byte to every message sent to every client* a failing build. This is the cheapest performance tool I know: encode your budget as a test, because humans don't re-read cost spreadsheets, but CI never forgets.

## The broadcast path: from one goroutine to a worker pool

<figure>
<img src="/images/blog/ws-fanout-budget.svg" alt="Broadcast fan-out: a price tick split to 16 workers, each owning a stable set of connections" />
<figcaption>Each connection is pinned to one worker, so no two goroutines ever write the same socket.</figcaption>
</figure>

Our first broadcast loop was the obvious one — one goroutine per replica, iterate subscribers, write:

```go
for _, conn := range conns {
    writeWithDeadline(conn, websocket.BinaryMessage, data)
}
```

The `writeWithDeadline` wrapper (100ms write deadline, evict on failure) prevents one dead TCP client from stalling the loop forever. But at scale the math stopped working. Single-goroutine write throughput is roughly 10,000 writes/sec at 0.1ms per write — fine for 2 simultaneous matches at 5K users, but at 4 matches broadcasting every second, the drain time per broadcast call exceeded the inter-call window. Broadcasts started stacking.

The fix was a **W=16 worker pool with stable per-connection routing**: each connection is assigned one worker at `AddConn` time (`connWorker map[*Conn]int`) and *never reassigned*, guaranteeing all writes to a connection come from the same goroutine — which means no write mutexes at all.

```
broadcast call → channel per worker → worker drains its connections
W=16, buffer=64 per channel
drain per worker at 5K users, 4 matches: ~31ms < 48ms window ✓
```

The two bugs caught in review before this shipped are the reason code review is a load-bearing institution:

**Bug 1 — the concurrent-write race.** The first implementation assigned workers as `i % W` on the *subscriber index*. If a connection's index changed between iterations (it can — subscriptions change), two workers could hold the same connection, and two goroutines could write to one TCP socket concurrently. Gorilla panics on that. The fix: routing keyed on the connection itself, assigned once, never recomputed. `i % W` distributes load but assumes indices are stable. They never are.

**Bug 2 — the ping mass-eviction.** The heartbeat path (30s ping / 45s timeout) initially shared the worker's exit condition: one heartbeat failure and every worker terminated, evicting *all* connections at once. A one-second Redis hiccup would have looked like a full outage. The fix split the `(enqueued, registered)` lifecycle so a ping failure evicts one connection, not the fleet.

Backpressure policy: when a worker's channel is full, we **drop the message** (logged, counted in `ws_broadcast_drops_total`) rather than block. A price tick is 100ms old in 100ms; a stalled broadcast queue is worth less than a dropped tick. Latency-sensitive broadcast is one of the rare cases where lossy is correct.

## Adapt the cadence, not just the code

The other 90% savings came from noticing that **not every second is equally valuable**. Football has a phase structure, so the broadcast cadence follows it:

- Pre-match, idle periods: **10s** between ticks
- Ball in play: 2s (Sportmonks feed cadence)
- 30 seconds after a goal — the peak-trading moment: **1s**

Every 100ms of cadence has a dollar figure attached, computed from the 95-byte wire budget. Combined with delta-gated publishes (don't send if price didn't change) and 250ms coalescing windows, the cost of real-time stops being linear in users.

One infra trap worth the price of admission: **Azure Container Apps WebSocket connections are sticky**, so scaling events force reconnects. Our scale-up script warms WS replicas 15 minutes *before kickoff* — scheduled against the fixture calendar, not reactive to load. Reactive autoscaling on a live sports feed is reactive to something that already happened.

## Testing a fan-out layer you can't load locally

The test tooling taught us its own lesson: **k6 can't decode msgpack**, so a k6 connection soak validates *establishment* (we ran 5K-connection and spectator scenarios) but not payload correctness. The real broadcast soak is a Node.js script that connects, decodes every frame, and asserts ≥99% valid msgpack decode with zero errors over 120s — because "the socket is open" and "the client is receiving sane data" are different failures, and only one of them shows up on your users' screens.

## The full stack, at budget

For the cost-curious, the whole platform — 2 API replicas, 3 WS replicas, a flusher worker, Postgres Flexible Server, Azure Redis, Container Apps environment — runs on roughly **$1,200/month at full design capacity**, and dramatically less with the nightly scale-to-zero scripts stretching the $200 free credit. For contrast, the serverless first draft (Azure Functions + Cosmos DB + Service Bus + Web PubSub) priced at ~$2,500/month *before* the Web PubSub bill alone (~$1,200/mo for 50K connections) made it unviable. The rewrite wasn't about languages; it was about who charges you for fan-out.

<figure>
<img src="/images/blog/ws-fanout-cost.svg" alt="Cost comparison: serverless first draft about 2500 dollars a month versus containers about 200 to 1200" />
<figcaption>Web PubSub alone was ~$1,200/mo for 50K connections. Owning the fan-out made the budget possible.</figcaption>
</figure>

I'm open to backend/Go roles in fintech. If your product has a real-time firehose and a budget, I'd love to talk. [LinkedIn](https://www.linkedin.com/in/amal-krishna-m-u)

## Resources

- Series: [Part 1 — atomic trades](/writing/atomic-trades-redis-lua/) · [Part 3 — write-behind](/writing/crash-safe-write-behind/) · [Part 4 — margin engine](/writing/margin-engine-offline-replay/)
- Studio: [xpar.in](https://xpar.in)
- Code: a public `ws-fanout` repo is in preparation. The production FTL source is proprietary, so it is not linked here.

*Next: the write-behind flusher — how Redis trades stay fast while Postgres stays truthful, and the 4,364 ticks we dropped learning it.*
