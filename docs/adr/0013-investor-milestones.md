# 0013. Investor milestones, the end of the game and the score

**Status:** Accepted, M1 prototype round 2 (Nov 2026).

## Context

The M1 prototype had one funding round the player could raise at any time, no goals and no end. In the first play-through the tester asked what the win condition was and played to 2030. Before the API opened in 2020, a model only raised the valuation for that one round, so the early years had no purpose.

The round-2 plan (section 3.1) replaces the round with a chain of investor milestones, ends the game after December 2023 and scores the player on the value of their stake. The GDD describes investor milestones in section 14.

## Decision

- **Rounds.** `FinanceState.rounds` lists every round offered, in order. The starting cash is the seed round and sells 10% of the lab (`SEED_EQUITY`). The four milestones in `MILESTONES` (`goals.ts`) each offer one round:

  | Round | Milestone | Full round before | Share sold |
  |---|---|---|---|
  | Series A | A model with Fluent text | Jul 2019 | 20% |
  | Series B | $1M of revenue in one month | Jan 2021 | 15% |
  | Series C | A model with Chat | Jan 2023 | 10% |
  | Series D | Best model better than the rival's latest (or frontier quality with no rival) | Jan 2024 | 10% |

- **Checked in order, every tick.** Only the next milestone is checked, so each is offered once, and reaching one can unlock the next in the same tick.
- **Offers.** When a milestone is reached, investors offer its share of the lab for `valuation × share`. After the target date the round pays half (`LATE_ROUND_SHARE`) for the same share. The terms are fixed when the offer is made, so waiting cannot inflate them. The offer stays open until the player takes it with `raiseFunding`, which names the round (or takes the oldest open one when it names none). Offers are independent: leaving one open never hides or blocks a later one, and the Goals panel shows every open offer. Taking a round sells a share of what the existing owners hold: `equitySold = 1 − (1 − equitySold)(1 − share)`.
- **Score.** `stakeValue()` is the valuation times the share the player still owns. It is the headline on the end screen, so every round has a cost as well as cash.
- **End.** `SimState.end` holds the month the game ends (a month index; it ends as that month starts) and whether it has. By default it ends when January 2024 starts. The sim emits `gameEnded` with the score once, and keeps stepping if asked, so bots and tests can run past the end. The worker stops time on the tick the game ends and refuses to start it again. `keepPlaying` moves the end to January 2028, once.
- **Playtest notes.** The end screen copies a plain-text summary with the real time spent paused and at each speed. The timer lives in the client, not the sim: real time never enters sim state.
- **Save version 5** adds `rounds`, `revenueTotal`, `api.share` and `end`, and drops `fundingRaised`. Equity an old save already sold stays sold, and its milestone chain starts at Series A.

All amounts, shares and dates are placeholders for balancing.

## Consequences

- Amounts scale with the valuation, so they track the frontier instead of fixed dollar sums: the historical bot raises about $18M for Series A in 2018 and $230M for Series B in 2020.
- The historical bot takes every round as soon as it is offered and reaches all four on time (Series D in April 2022). It still gets a cash grant when it cannot pay for frontier compute, but far less than before ($20M in all). Capability unlock years are unchanged.
- Declining an offer is allowed and keeps the stake whole, so a player can trade cash for score.
- The milestone conditions are code, not content. If mods need their own milestones, they move to a data file with a condition type.
