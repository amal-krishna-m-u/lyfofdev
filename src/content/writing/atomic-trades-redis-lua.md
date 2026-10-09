---
title: "0.5ms atomic trades with zero distributed locks: building an AMM inside Redis Lua"
description: "Every trade touches a wallet, a position, a price, and a leaderboard. Four ways to be half-done. We used zero locks to make that impossible."
publishedAt: 2026-09-16
tags: ["Go", "Redis", "System Design", "Fintech", "FTL"]
coverImage: "/images/blog/covers/atomic-trades.svg"
coverAlt: "Cover card: 0.5ms atomic trades with zero distributed locks, an AMM inside Redis Lua"
crossposted: []
---

> This post is part 1 of a 4-part series on engineering FTL (ftl.jetafutures.com), a live football trading platform where players trade virtual shares of World Cup 2026 footballers with prices driven by real match data. Published with the client's permission. The core of this system now lives as an open-source skeleton: [redismm](https://github.com/amal-krishna-m-u/redismm).

Every trade on a market has to do five things at once: check the buyer's balance, debit it, update their position, move the price, and update the leaderboard. If any two of those can interleave from two concurrent requests, you can double-spend. If the process dies between them, you can debit a wallet and never fill the order.

The textbook answers are a Postgres transaction with `SELECT ... FOR UPDATE`, or a distributed lock. Both work. Both make your trade path pay the latency of a network round trip to a disk-backed system under contention — and on a live-match day, every position on the pitch trades against the *same instrument*, so contention isn't the exception, it's the shape of the workload.

We took a different route: **the entire trade — validation, pricing, debit, position, leaderboard, even the price broadcast — is one Redis Lua script.** Redis executes Lua scripts single-threaded and atomically. No lock exists in our trade path, because the execution model *is* the lock.

## The market maker: a linear bonding curve

FTL isn't an order book — there's no counterparty waiting on the other side. It's an automated market maker (AMM) with a linear bonding curve:

```
price = basePrice + k × netSharesSold
```

Buy and the price slides up the curve; sell and it slides back down. `k` controls liquidity: high `k` means prices move sharply on small trades. The nice property of a linear curve is that fills have a **closed form**. Buying `q` shares when `net` shares are outstanding costs an arithmetic series:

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

## What I'd do differently now

Extracting this engine into a standalone open-source library ([redismm](https://github.com/amal-krishna-m-u/redismm)) forced a re-read of every line, and re-reading with fresh eyes found three things I'd gotten wrong:

**The Lua hot path looped per-share while Go had the closed form.** The script computed fills with `for i = 1, quantity` — O(quantity) *on Redis's single thread*, inside the atomic script. Every share of a big order was a turn of the one crank that also processes every other trade on the platform. The closed-form arithmetic series (already sitting in `amm.go` for display!) replaced it — O(1) regardless of order size, with a property test proving the closed form equals the loop for randomized inputs.

**Business rejections held the idempotency claim for nothing.** A rejected trade (slippage, insufficient balance) mutated nothing — but it kept the `SET NX` claim for 24 hours *without caching the error response*. So a retried request hit the duplicate branch, found no cached result, and got `{status: "duplicate"}` — the actual rejection reason was gone forever. The fix: claims protect effects; effect-free paths release. Rejections now `DEL` the claim, so a retry gets the real outcome (or fills once the user fixes state).

**A missing wallet minted money.** The script seeded any absent wallet with a default balance — meaning a typo'd user ID got a free wallet, silently, inside the hot path. Wallet creation became an explicit, audited `SeedWallet` call; the trade path returns an error instead.

The pattern across all three: **consequences that are invisible at 100 users and page-one-of-the-postmortem at 100K.** Writing the library with "a stranger will read this" eyes found what a year of "it works in production" didn't.

## What this buys us at 50K users

- **Zero locks in the hot path.** Contention doesn't exist at the data-structure level; Redis serializes scripts for you.
- **Idempotency with replay**, at the boundary where retries actually arrive.
- **Atomic leaderboard + broadcast**: the price update your phone receives was published by the same script that debited the wallet — no eventual-consistency window where chart and wallet disagree.
- **Postgres stays out of the hot path entirely.** It's the ledger, filled in asynchronously by a write-behind flusher — which is exactly what part 3 of this series is about.

If this pattern is useful to you, the genericized engine is at [redismm](https://github.com/amal-krishna-m-u/redismm) — bonding-curve AMM, idempotency-with-replay, and the leaderboard delta invariant, extracted from production with the sport-specific bits stripped.

I'm open to backend/Go roles in fintech — if your team wrestles with atomic trading paths, I'd love to talk. [LinkedIn](https://www.linkedin.com/in/amal-krishna-m-u)

*Next in the series: streaming those price updates to 50K WebSocket clients over a 95-byte wire budget — on a $200/month infra budget.*
