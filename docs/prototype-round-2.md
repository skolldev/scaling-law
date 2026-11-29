# Prototype round 2

The plan for a second pass on the M1 prototype, before outside playtests. It follows the first internal play-through of the deployed prototype (commit `0201aa2`). Part of [M1](milestone-plan.md#m1--prototype).

*Draft 1 · 29 Nov 2026 · numbers marked placeholder are balance proposals for the historical bot to check*

## Contents

1. [What the first play-through showed](#1-what-the-first-play-through-showed)
2. [Goal of this round](#2-goal-of-this-round)
3. [Changes](#3-changes)
4. [Out of scope](#4-out-of-scope)
5. [Order of work](#5-order-of-work)
6. [Tests and checks](#6-tests-and-checks)
7. [Exit criteria](#7-exit-criteria)
8. [Open questions](#8-open-questions)
9. [Results of the internal replay](#9-results-of-the-internal-replay)

---

## 1. What the first play-through showed

The tester played from 2017 to 2030. The training loop was not fun yet. Most of the problems come from one thing: the game asks the player to decide without showing what each choice buys, and gives no reason to want anything.

| Finding | Cause in the build |
|---|---|
| "I had no idea what research does." | A technique's effect is only in a hover tooltip. Every technique goes public on its field year anyway, so research buys a few months, and nothing shows what those months are worth. |
| "How many tokens or parameters?" | The planner is two log sliders of raw numbers. Before *Scaling laws* it shows almost nothing. |
| "I never once post-trained." | Post-training sits in a "Kind" dropdown. It is also pointless: a pretraining run with human-labeled and preference data in the mix gets Chat on its own. |
| "What's the win condition?" | There is none. The prototype has no goals and never ends. |
| "Why train before the API exists?" | Before 2020 a model only raises the valuation for the one funding round. |
| A 1T model cannot be served | Serving costs 2 × N FLOPs per token, so a 1T model gets about 60 tokens/s per Gen 6 chip. Nothing in the planner says so. |
| $10 per million tokens against a going rate of $0.001 still earned $4.5B a month | The API market grows 6× a year forever (8 trillion tokens/s by 2030), so a 0.002% share overloads any cluster. One going price for all models deflates 0.4× a year forever. Prices are whole cents per million, so the rival cannot go below $0.01. |
| The page crashed with `MoneyError` | The valuation passed $90 trillion, the most money values can hold. It grows 10× every 30 quality points with no limit, plus 180× monthly revenue. The Money panel computes it on every render, so the overflow check took down the page. |

## 2. Goal of this round

Make the decisions readable and give them a reason, then test again. The core question stays the same as M1: *is planning and running a training run fun on its own?* A loop that is hard to read is cheaper to fix than a loop that is not fun, so we fix readability before judging the loop.

Target length is unchanged: 2017 to the end of 2023 in about 45 minutes at 1×.

## 3. Changes

### 3.1 Goals: investor milestones

The single funding round becomes a chain of rounds. Each round is offered when the lab reaches a milestone, so the chain also teaches the systems in order. Matches the GDD's investor milestones (section 14).

| Round | Milestone | Teaches |
|---|---|---|
| Seed | Game start: $5M | |
| Series A | Train a model with Fluent text | Planning and running a run |
| Series B | Serve it on the API and earn $1M in one month | Serving, the train-vs-serve split, pricing |
| Series C | Release a chat model | Post-training |
| Series D | Ship a model that beats the rival's latest | The race |

- Hitting a milestone before its target date gives the full round. Later gives a smaller round. Dates follow the history: Series A by mid-2019, Series B by end of 2020, Series C by end of 2022, Series D by end of 2023. Amounts and dates are placeholders.
- Each round sells equity. The valuation sets how much.
- A **Goals panel** shows the current milestone, its target date and the reward. When a milestone is reached, a short note says what the next one needs.

**End of the game.** The game ends in December 2023 with a summary screen:
- **Headline score:** the value of the player's stake (valuation × share the player still owns), so raising money early has a cost.
- Best model against the rival's best, API revenue and share, milestones hit and when.
- A **Copy for playtest notes** button that also copies time spent paused and at each speed (the session tracker offered earlier).

A **Keep playing** button continues as a sandbox to December 2027, then the game stops. The economy changes in 3.5 must hold up to 2027.

*Done in step 3: see [ADR 0013](adr/0013-investor-milestones.md). Changes from this plan:*
- *Each round sells a fixed share of the lab (Seed 10%, A 20%, B 15%, C 10%, D 10%) for that share of the valuation, so amounts follow the frontier rather than fixed sums. A late round pays half for the same share.*
- *A round is an offer the player takes in the Goals panel, not automatic cash. Its terms are fixed when it is offered, and leaving it keeps the stake whole.*
- *Series D compares the best model with the rival's latest release, or with frontier quality when there is no rival.*
- *The historical bot still gets a cash grant when it cannot pay for frontier compute, now much smaller.*

### 3.2 Post-training becomes its own step

Matches GDD section 09: a chat model is a base model plus instruction tuning and preference training.

- **Pretraining** uses only pretraining techniques and pretraining data. Base models can get Fluent text, Code and Long context.
- **Post-training** on a base model adds the post-training techniques and data. Only post-trained models can get Instruction following, Chat, Tool use, Reasoning and Computer use.
- Content: data sources gain a `stage` field (`pretraining` or `post_training`). Human-labeled and preference data are post-training only. Techniques already have `field = "post_training"`. The rule lives in the schema and the scaling code, not in the UI.
- **A second run slot for post-training.** A post-training run can run alongside a pretraining run on a small share of the training compute, so the player can ship small upgrades during a long base run. Placeholder: post-training may use up to 10% of the training share.
- **Model cards** get a **Post-train** button that says what it adds before you click: "Adds Instruction following and Chat. About 3 weeks. $1.2M of data." When it can't add anything yet, it says why: "Needs Instruction tuning (public in 2022, or research it)."
- When a new post-training technique goes public or is researched, a note names the models it would improve: "Function calling could give Atlas 3 Tool use. Post-train it again."

The intended rhythm: one big, risky base run a year and cheap post-training runs between them.

*Done in step 2: see [ADR 0012](adr/0012-post-training-step.md). Changes from this plan:*
- *Synthetic and user data are post-training sources too.*
- *A post-training run needs at least 5% of its base model's pretraining compute, so it is never instant. Alone it takes about a twentieth of the base run's time; beside a pretraining run, about half.*
- *The planner now plans base models only. Post-training starts from the Models list.*

### 3.3 The planner starts from outcomes

- The player first chooses a **budget**: how many months of the cluster's training share to use (1 to 12). This sets the FLOPs. The planner then offers three **recipes**:

| Recipe | Shape | Trade-off |
|---|---|---|
| **Best quality** | The best split of parameters and tokens the lab knows | Biggest model for the budget, so dearest to serve |
| **Cheap to serve** | A quarter of the parameters, four times the tokens | A few quality points less, a quarter of the serving cost |
| **Quick test** | A quarter of the budget, best split | Done sooner, lower quality |

- Each recipe card shows: quality (a range before *Scaling laws*), capabilities it should reach, months, data cost, and **serving**: tokens/s per chip and how many chips today's API demand would need.
- **Custom** opens the current sliders.
- Knowledge changes how good the advice is, not whether there is advice. Before *Compute-optimal scaling*, "Best quality" uses the old rule of thumb of about 2 tokens per parameter (a pre-2022 habit) and is labeled "Rule of thumb". After it, the planner uses 20 tokens per parameter and the card shows how much quality the switch gained. This makes the research's value visible.
- Before *Scaling laws*, quality shows as a range of ±8 (the current `VAGUE_MARGIN`) and the loss curve stays hidden.

*Done in step 4: see [ADR 0014](adr/0014-planner-plan-options.md). Changes from this plan:*
- *In code the recipes are **plan options**, since Recipe already names what a run trains with. The interface shows no word for them, just the three cards.*
- *Best quality is not fixed at 20 tokens per parameter. Under the published fit the best split is 80 to 160 at the compute players use, and a fixed 20:1 lost to Cheap to serve. After Compute-optimal scaling, Best quality searches for the best split.*
- *Before Compute-optimal scaling the first card is called **Biggest model** (rule of thumb), because Cheap to serve often beats it. The rename when the research lands shows what it bought.*
- *Chip counts for serving appear only once the lab can open an API. They are sized for the lab's own API demand, or 10% of the market before it has one.*
- *The planner already shows what Compute-optimal scaling adds (part of 3.4).*

### 3.4 Research shows its payoff

Each technique in the Research panel gets payoff tags in the player's terms, computed from the sim, not written by hand:

- **Quality:** "+6 on your next run". This comes from the planner's current plan, with and without the technique.
- **Capabilities:** "Unlocks Chat (with Chat assistant)".
- **Products and data:** "Opens the API", "Unlocks preference data".
- **Planner:** "Shows the quality curve", "Suggests the best size".
- **Time:** "Public in Jan 2022. Researching now gets it about 9 months early."

The planner shows the same thing from the other side: "Researching Compute-optimal scaling would add about 6 quality to this plan."

When research finishes, the note says what changed: "Few-shot prompting done. You can open the API now, 14 months before anyone else."

*Done in step 5: see [ADR 0015](adr/0015-research-payoff-and-run-report.md). Changes from this plan:*
- *The quality tag uses the planner's real settings, which moved from the planner panel into the Prototype so Research can read them.*
- *Before research, the time tag says when research would be too slow to beat the field clock.*

### 3.5 API economy

- **The going price depends on quality.** Frontier quality has a price that falls slowly. Each step behind the frontier is much cheaper. That matches how real prices fall fast for a fixed level of skill but slowly at the top.
  - *Frontier quality* for a month is the quality of a compute-optimal model at that month's frontier compute with the techniques public then. `rival.ts` already does this calculation, so it moves into one shared function.
  - Placeholder: frontier price $20 per million tokens in 2020, ×0.8 a year. Ten times cheaper for every 20 points behind the frontier.
- **Appeal compares each model's price with its own going price.** Charging 10× the going price cuts appeal about 30× (elasticity 1.5, unchanged).
- **Market growth slows.** Placeholder: ×6 a year to 2023, ×2.5 a year to 2027, then flat (the historical compute curve ends in 2027).
- *Done in step 1: see [ADR 0011](adr/0011-api-market.md).*
- **Finer prices.** Prices go down to $0.0001 per million tokens. This changes the stored price unit, so `SAVE_VERSION` goes up with a migration.
- **Valuation** compares the best model with frontier quality instead of using absolute quality, plus a revenue multiple. It is capped well below the money limit (placeholder: $10 trillion).
- **Crash guard.** Each prototype panel sits in an error boundary, so one failing panel shows an error box instead of a blank page.

### 3.6 After every run: a short report

To help players say why a run went well or badly (an M1 exit criterion), a finished run shows a report:
- Quality, and what limited it most: too few tokens, too few parameters, weak data or missing techniques.
- Incidents and what each cost in time or quality.
- Capabilities gained, and the nearest capability missed with what it lacked: "Chat: needs post-training."

*Done in step 5: see [ADR 0015](adr/0015-research-payoff-and-run-report.md). Changes from this plan:*
- *The report is stored on the model (save version 6), so it survives saving and loading. The newest model's report opens by itself in the Models list.*
- *Each limit comes with a tip: which plan or data mix to try.*
- *Run incidents now record the time they cost.*

## 4. Out of scope

- Contracts and classic NLP products. The milestone chain replaces them as the early-game purpose for now. Revisit if 2017–2019 still feels empty.
- Distillation and inference techniques. "Cheap to serve" covers the serving trade-off for this round.
- More rivals, a chat app product, map and building work. Those stay in M2.

## 5. Order of work

Each step ends playable, so the internal tester can try it before the next one.

1. **Economy and crash guard (3.5).** Fixes the exploit and the crash. Save version bump.
2. **Post-training step (3.2).** Schema change, second run slot, model card actions. Save version bump if not folded into step 1.
3. **Goals and end screen (3.1).** Milestone chain, Goals panel, summary, copy button with the session timer.
4. **Planner recipes (3.3).**
5. **Research payoff tags and run report (3.4, 3.6).**
6. **Internal replay**, then outside playtests.

Estimate: about 3 weeks, inside the 4-week repeat the M1 exit criteria allow.

Docs to update along the way:
- An ADR for the quality-based going price and market model.
- An ADR for the pretraining/post-training split.
- Glossary entries: Investor milestone, Recipe, Post-training run, Frontier quality, and a revised Going price.

## 6. Tests and checks

All in `packages/sim` unless noted.

- **Pricing:** a model priced at 100× its going price earns less in a month than the same model priced at its going price.
- **Market size:** a lab with the bot's cluster in 2027 earns less than a fixed ceiling, and valuation stays below its cap.
- **Post-training:** a pretraining run with every technique and all data does not get Chat. Post-training that base does.
- **Second run slot:** a post-training run finishes while a pretraining run continues, and the two together never use more than the training share.
- **Milestones:** each is offered once, the full round before its date and the smaller one after.
- **Planner:** "Best quality" gains quality once *Compute-optimal scaling* is known. "Cheap to serve" has a quarter of the serving cost.
- **Research payoff:** the quality tag matches the planner's preview with and without the technique.
- **Saves:** every fixture in `test/saves/` still loads. Add a new fixture at the end of the round.
- **Historical bot** (`tools`): still unlocks code in 2021 ± 1 and chat in 2022 ± 1. It now raises funding through milestones instead of granting itself cash, and reports which milestones it hit and when.
- **e2e:** the smoke test adds a post-training run and checks the Goals panel.
- `pnpm check`, `pnpm determinism` and `pnpm e2e` pass.

## 7. Exit criteria

Before outside playtests, the internal tester replays 2017–2023 and:
- post-trains at least once without being told to,
- can say why they queued their first three research items,
- picks a recipe other than the default at least once,
- finishes with a score and can say what they would do differently.

Then the outside playtests use the M1 exit criteria unchanged.

## 8. Open questions

- **Start year.** Stay in 2017 with Series A as the early goal, or start in 2019 so the API is closer? This plan keeps 2017. If the first two years still feel empty in the replay, move the start.
- **Score.** Is the value of the player's stake the right headline, or should beating the rival count for more?
- **Post-training slot size.** Is 10% of the training share enough to feel useful without making base runs drag?

## 9. Results of the internal replay

The internal tester replayed 2017–2023 on the finished round (29 Nov 2026, 24 minutes of real time, 11 of them at 4×). The decision after it: **move on to M2 without outside playtests**, and carry the findings below into M2's scope (see [M1 outcome](milestone-plan.md#outcome)).

### What happened

| | Replay | Target (history) |
|---|---|---|
| Series A: Fluent text | Apr 2017 | by mid-2019 |
| Series B: $1M in a month | Jul 2018 | by end of 2020 |
| Series C: chat model | Nov 2019 | by end of 2022 |
| Series D: beat the rival | Nov 2019, the same month | by end of 2023 |
| Best quality in 2023 | 110 | frontier about 91, rival 101 |
| API in Dec 2023 | 78% of the market, $730M a month | |
| Funding rounds taken | none (owns 90% at the end) | |

The tester put all the starting cash into researchers and researched straight to the API (*Few-shot prompting*, public in 2020). API revenue then paid for everything else, so they never took a funding round, though it was close. They only ever picked the Cheap to serve plan.

### Exit criteria

| Criterion | Result |
|---|---|
| Post-trains at least once without being told | **Met.** Every base model got a chat version. |
| Can say why they queued their first three research items | **Partly.** The first ones were a deliberate rush to the API. After that: "I had absolutely no clue what each research would do." |
| Picks a recipe other than the default | **Met,** but always the same one: Cheap to serve. |
| Finishes with a score and can say what to do differently | **Met.** |

The loop reads now, but it does not balance.

### Findings

1. **A research rush wins.** Research is cheap ($160k a year buys 8 points a month; *Generative pretraining* costs 140) and nothing makes researching years ahead of the field clock harder. A lab can pull 2018–2022 techniques into 2017–2019 and open the API with no competition. This confirms the early-runaway risk in ADR 0010.
2. **Money never bites, so funding rounds do not matter.** Taking no round is always right, because the score is the player's stake. The tester came close to needing a round, so a small change may be enough once the rush is slowed.
3. **Early quality leads pay too much.** With low frontier quality and cheap compute, a lead of 20 points or more charges up to 10× the going price.
4. **Cheap to serve always wins.** The lab was limited by serving all game (demand 42.5M tokens/s against 20.8M of capacity). A quarter of the serving cost for about a point of quality is the right call, as ADR 0014 predicted.
5. **Research is unreadable after the first few items.** 12 of the 29 techniques from 2012–2025 have no effect in the sim at all, and some are only stepping stones the tags do not mention. Capability tags ("Unlocks Code") never say what the capability earns, although Code roughly triples API appeal.
6. **Smaller holes:** ML engineers are a weaker copy of researchers; chip memory and interconnect are ignored, so the Gaming GPU beats Data GPU 1 and 2 (both already in M2 scope). The API panel runs "quality 110take offline" together, and the Models actions column gets cramped.

Fixed during the replay: paused commands skipped time, and an open Series A hid Series B.

