# 0014. The planner offers plan options for a training budget

**Status:** Accepted, M1 prototype round 2 (Nov 2026).

## Context

In the first play-through the tester asked "How many tokens or parameters?" The planner was two log sliders of raw numbers, and before *Scaling laws* it showed almost nothing. It also hid serving: a 1T model serves about 60 tokens/s per Gen 6 chip, and nothing in the planner said so.

The round-2 plan (section 3.3) starts the planner from outcomes. The player picks a budget in months, the planner offers three recipes (Best quality, Cheap to serve, Quick test), and knowledge changes how good the advice is. The plan assumed "Best quality" would use 20 tokens per parameter once the lab knows *Compute-optimal scaling*.

Building it showed that 20 tokens per parameter is not the best split under our formula. The published Chinchilla constants (Hoffmann et al. 2022, approach 3, kept by ADR 0010) put the optimum at 80 to 160 tokens per parameter at the compute players use, and the quality curve is flat near the top. A fixed 20:1 "Best quality" scored about a point *below* "Cheap to serve" (80:1), which would teach the wrong lesson.

## Decision

- **Plan options.** `planOptions()` (`planner.ts`) takes a budget of 1 to 12 months of the cluster's current training share. That sets the compute. It returns three `PlanOption`s, each a ready-to-start `RunSpec` with predicted quality, capabilities, months, data cost, serving tokens per second per chip, and the chips needed for serving demand. They use the player's data mix and checkpoint interval.
  - **Best quality:** the best split the lab knows for the whole budget.
  - **Cheap to serve:** a quarter of Best quality's parameters on four times its tokens. Same compute, a quarter of the serving cost.
  - **Quick test:** the best split the lab knows for a quarter of the budget.
- **Knowledge.** Before *Compute-optimal scaling*, the best split the lab knows is the rule of thumb of 2 tokens per parameter (a pre-2022 habit). The option is flagged `ruleOfThumb`, and the interface calls it **Biggest model**: next to it, Cheap to serve often scores higher, which is true to history. After the research, the option becomes **Best quality**. Before *Scaling laws*, quality is a range of ±`VAGUE_MARGIN`.
- **Best quality searches.** `bestSplit()` tries tokens-per-parameter ratios from 2 to about 1,000, 10% apart, and keeps the one that scores best with the lab's techniques and data. The search is just a loop with multiplication, so it needs no transcendental math and stays deterministic. Because quality accounts for repeated data, the search respects the size of the data mix. The planner's "Best use of this compute" suggestion in custom mode uses the same function.
- **The research payoff is shown.** `optimalGain` is how much quality Best quality gains over the rule of thumb for this budget. The planner shows it as what the research would add (before it) or added (after it). This is the planner side of round-2 section 3.4.
- **Serving.** Chip estimates are sized for the lab's own API demand when its API is running, otherwise for 10% of the API market (`SERVING_REFERENCE_SHARE`, a placeholder). The interface shows them only once the lab can open an API.
- **Custom size** keeps the old parameter and token sliders, prefilled from the selected option.
- **Names.** In code these are *plan options*, because **Recipe** already names the N, D, techniques and data a run trains with.

The planner is pure and reads state. No save change.

## Consequences

- Rivals, the historical bot and frontier quality still use 20 tokens per parameter, so prices, valuations and capability years are unchanged. A player who knows *Compute-optimal scaling* can beat frontier quality at the same compute by one or two points. That is a small edge, and it is earned by research.
- Cheap to serve now costs only about a point of quality for a quarter of the serving cost. That is close to the real trade-off (labs overtrain small models to serve them cheaply), but it makes Cheap to serve the right choice for most served models. If playtests show nobody picks Best quality once the API is open, the levers are serving prices or a steeper formula (a re-fit, which ADR 0010 avoided).
- 2 tokens per parameter costs 4 to 7 quality points against the best split, so *Compute-optimal scaling* has a visible payoff.
