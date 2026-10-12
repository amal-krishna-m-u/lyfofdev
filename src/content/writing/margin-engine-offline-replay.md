---
title: "Your position gapped while you were offline: liquidation fairness via offline replay"
description: "A user's phone screen is off for 8 minutes. A goal is scored. Their leveraged position should have been liquidated. At what price do you liquidate it?"
publishedAt: 2026-10-07
tags: ["Go", "Fintech", "Trading Systems", "Risk Engines", "FTL"]
coverImage: "/images/blog/covers/margin-engine.jpg"
coverAlt: "A phone face-down beside a price tape with a sudden gap and an hourglass"
crossposted: []
---

> Part 4 of a 4-part series on engineering FTL, a live football trading platform with leveraged CFD-style positions. Published with the client's permission. The production codebase is proprietary. A public skeleton of this component (`marginlite`) is in preparation.

A user opens a leveraged position at 55. Their phone screen goes off — WhatsApp, lock screen, whatever. Eight minutes later a goal is scored, the price gaps to 31, and their margin level blows through the liquidation threshold. *They never saw it happen.*

Now they reopen the app. Here's the question that defines whether your platform is fair or a casino:

**At what price do you liquidate their position — the price *now*, or the price at the moment of breach?**

Liquidating at the current price means the platform ate the gap on their behalf — if the price bounced back in those 8 minutes, they were liquidated on a phantom loss. Not liquidating at all means a position that *should* have died is still open, running on equity that doesn't exist. Every leveraged product — CFDs, perpetuals, prediction markets — has this problem, and most systems quietly solve it wrong by doing whichever of the two wrong things is easier.

Our answer: **replay the offline window.** When the user reconnects, we re-simulate every price tick they missed against their open positions, and liquidate at the *breach-tick* price — the price at the exact moment their margin level actually crossed the threshold.

## The margin model, in one function

Margin level is the ratio that decides everything:

```
margin_level = equity / used_margin × 100
equity       = balance + Σ unrealized PnL across open positions
```

Cross below the margin-call threshold: warn. Cross below the washout threshold (50%): force-close positions until the level recovers. The decision core is a pure function — no I/O, no side effects:

```go
func cascadeWashouts(userID string, balance float64, lives []live) (MarginState, bool, []WashoutStep) {
    for {
        totalUsed, totalPnL := 0.0, 0.0
        for _, l := range lives {
            totalUsed += l.margin
            totalPnL += l.pnl
        }
        equity := balance + totalPnL
        level := (equity / totalUsed) * 100

        // Stop when healthy or nothing left to close
        if totalUsed == 0 || level > WashoutThreshold || len(lives) == 0 {
            return state, emitCall, washouts
        }

        // Close the largest loser first
        sort.SliceStable(lives, func(i, j int) bool {
            if lives[i].pnl == lives[j].pnl {
                return lives[i].row.ID < lives[j].row.ID  // deterministic tiebreak
            }
            return lives[i].pnl < lives[j].pnl
        })
        washouts = append(washouts, WashoutStep{...worst...})

        // Simulate the close: realize the loss, drop the position, re-check
        balance += worst.pnl
        lives = lives[1:]
    }
}
```

Three design choices in there that each earn their place:

**Cascade, not single-shot.** One washout might not be enough — if the loss was catastrophic, closing the worst position may still leave the level below 50%. The loop closes the next-worst, recomputing equity each time, until the level recovers or nothing is left.

**Worst-first is a fairness policy, not an implementation detail.** Closing the biggest loser recovers the most equity per close, so the cascade is *shortest possible* — the user loses the fewest positions that the math allows. An arbitrary close order would liquidate positions that didn't need to die.

**Deterministic tiebreaks.** The stable sort falls back to position ID, so the same inputs always produce the same washout order — on the live path, in tests, and (this is the critical one) in the replay.

## Pure core, thin shell

`cascadeWashouts` touches nothing. Redis and Postgres reads happen in a shell around it; the washout list it returns is applied by a separate executor that routes each close through the normal position-close path (so leaderboards, XP, and notifications behave identically to a manual close).

This separation is what makes the replay possible at all: the same decision function runs against *live state* or against *reconstructed historical state*, and produces identical decisions. When your risk engine is a pure function of (balance, positions, prices), "what would have happened" is just that function with old prices.

## The replay: honoring the breach, at the breach price

<figure>
<img src="/images/blog/margin-replay-timeline.svg" alt="Timeline: offline window, goal gap to 31, breach tick, reconnect replay liquidating at the breach price" />
<figcaption>The replay walks every missed tick. The liquidation fires at the tick where the margin actually crossed the threshold.</figcaption>
</figure>

When a user's last WebSocket connection drops, a hub edge hook (connection count transitioning 1 → 0) stamps `last_seen:{userID}` in Redis. When the first connection comes back (0 → 1), a symmetric hook fires `ReplayLastSeen`:

```go
func (s *Service) ReplayLastSeen(ctx context.Context, userID string) ([]WashoutStep, error) {
    from := time.UnixMilli(redis.Get(ctx, "last_seen:"+userID))
    to   := time.Now()
    // 1. Pull positions that were open BEFORE the window started
    // 2. Pull price_ticks for those instruments over [from, to], chronologically
    // 3. Walk tick by tick; at every tick, run the cascade
    // 4. Washouts fire at their BREACH-TICK price, not today's price
    steps := replayLogic(balance, candidates, ticks, currentPrice, usedMargin)
    ...
}
```

The replayed washout steps carry a `BreachTime`, and the executor closes each position **at the price on that historical tick**. The user's app opens, the replay completes within ~1 second, and the ledger says what would have happened if they'd been watching. No phantom losses from post-gap bounces, no zombie positions running on dead equity.

A bug from production worth admitting: the first version filtered replay candidates with `OpenedAt < window_end` — which wrongly admitted positions opened *mid-window* (during the user's disconnection!). Replaying those against a balance that doesn't reflect their opening produced garbage washouts. The correct filter is `OpenedAt <= window_start`. Small bug, big fairness consequence — position-set selection deserves the same scrutiny as the math.

The same replay runs as `ReplayUsersAtFT` before full-time liquidation, so the end-of-match snapshot only sees positions that would genuinely have survived their offline windows.

## The edges: throttles, backstops, and users who never come back

The live path evaluates margin on every price tick for users holding that instrument — but a naive "evaluate on every tick" burns Redis with redundant work, and one washout cascade could re-trigger itself in a loop. Three guards:

1. **Per-user 10s throttle** — a Redis `SET NX` key per user; evaluation skips if one ran <10s ago. A goal moving the price 30% doesn't need 50 evaluations in the same second; one washout cascade handles it.
2. **5-minute backstop sweeper** — catches users who never reconnect. If someone's last evaluation is stale and they hold open positions, the sweeper replays their window server-side. Fairness can't depend on the user's app coming back online.
3. **Margin-call cooldown (30 min)** — one notification per cascade episode, not one per tick below the warning threshold.

Performance is a non-issue at honest scale: the replay is O(T × P²) worst case, but for a typical user (5 positions, ~1 tick/sec, 5-minute offline window ≈ 300 ticks) that's ~7.5K operations — microseconds of work for a fairness guarantee most platforms don't offer.

## Why this matters beyond football

Strip the sport out and this is the architecture of any leveraged product where users go offline: **the risk engine must be a pure, deterministic function of state, and "state" must be reconstructable for any past window.** That requires:

- Price history persisted per tick (our `price_ticks` table — which the write-behind flusher from part 3 fills).
- Edge hooks on connection lifecycle (`0→1` and `1→0` transitions, fired once per *user*, not per tab — multi-device users taught us that the hard way).
- Breach-price honesty in the washout executor.

The general pattern — offline-window replay with breach-price liquidation — is rare even in commercial trading platforms. A public `marginlite` skeleton (evaluator, cascade, tick-replay) is in preparation. The production FTL source stays with the client.

I'm open to backend/Go roles in fintech. Risk engines are where correctness matters most and is verified least — I'd love to work on yours. [LinkedIn](https://www.linkedin.com/in/amal-krishna-m-u)

## Resources

- Series: [Part 1 — atomic trades](/writing/atomic-trades-redis-lua/) · [Part 2 — WebSocket fan-out](/writing/websocket-fanout-50k-users/) · [Part 3 — write-behind](/writing/crash-safe-write-behind/)
- Studio: [xpar.in](https://xpar.in)
- Code: a public `marginlite` repo is in preparation. The production FTL source is proprietary, so it is not linked here.

*That closes the series. All four systems — the Lua AMM, the fan-out layer, the write-behind flusher, and this engine — ran live on FTL during the 2026 World Cup. The platform is offline now.*
