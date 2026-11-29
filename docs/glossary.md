# Glossary

Terms used in code, data and design documents. Use these names in identifiers, UI text and discussion. If a term needs to change, change it here first.

## Game terms

| Term | Meaning | In code |
|---|---|---|
| **Run** | One training run of a model, from planned spec to final checkpoint. Has a compute budget, a live quality curve and run incidents. Not a "job" or "experiment". A **pretraining run** builds a base model from pretraining data. A **post-training run** starts from an existing base model, keeps its quality and adds post-training techniques and data (ADR 0012). | `Run`, `RunSpec` |
| **Run slot** | Where a run trains. A lab has one pretraining slot and one post-training slot. When both train, post-training gets 10% of the training compute. | `RunSlot`, `LabState.run`, `LabState.postRun` |
| **Data stage** | Whether a data source is for pretraining or post-training. | `DataSource.stage` |
| **Post-training offer** | What post-training a base model can do now: the capabilities it adds, a ready run, its time and cost, or what it waits for. | `postTrainingOffer()` |
| **Run incident** | Something that goes wrong (or surprisingly right) during a run: node failure, loss spike, data bug, overheating, power cap, eval surprise. The GDD calls these run events; code says incident so they are not confused with sim events. | `RunIncident` |
| **Checkpoint** | A saved point in a run. A loss spike rolls the run back to the last one. | `Run.checkpoint` |
| **Model** | What a finished run produces: parameters, tokens trained, quality and capabilities. | `Model` |
| **Recipe** | What a run trains with: parameters N, tokens D, known techniques and data mix. The scaling formula turns it into quality. | `Recipe` |
| **Training budget** | How long a planned base model may train, in months of the cluster's current training share (1 to 12). It sets the run's compute. | `planOptions()` |
| **Plan option** | One of the planner's three ways to spend a training budget: Best quality, Cheap to serve (a quarter of the size on four times the tokens) and Quick test (a quarter of the budget). Before Compute-optimal scaling, Best quality is the lab's rule of thumb of 2 tokens per parameter, shown as "Biggest model" (ADR 0014). Not called a recipe in code, because Recipe means what a run trains with. | `PlanOption`, `PlanKind` |
| **Best split** | The split of compute into parameters and tokens that scores best with the lab's techniques and data. Found by search once the lab knows Compute-optimal scaling; above 20 tokens per parameter at large compute. | `bestSplit()` |
| **Payoff tag** | What a technique buys, in the player's terms: quality on the planned run, capabilities, the API, data, planner advice, and when it goes public against how long research takes (ADR 0015). | `PayoffTag`, `researchPayoff()` |
| **Run report** | What a finished run leaves on its model: what held it back most (split, data or techniques, each as quality gained if fixed), incidents and the time they cost, capabilities gained and the nearest one missed. | `RunReport`, `runReport()` |
| **Quality score** | What players see instead of loss (gate G0): `80 × log10(2 / (loss − E))`, about 12 points per 10× effective compute. The 2025 frontier is near 100. | `qualityScore()` |
| **Technique** | A research result that changes what a lab can do: a formula multiplier, a new capability, a model type or a UI unlock. Researched, published or kept secret. | `Technique`, `data/techniques.toml` |
| **Capability** | Something a trained model can do (fluent text, chat, code...). Appears when techniques, data and loss all meet their requirements. Plays the role of features in Software Inc. | `Capability`, `data/capabilities.toml` |
| **Field year** | The year a technique becomes public at the latest in Historical mode (in January). The list of field years is the **field clock**. | `Technique.field_year`, `advanceFieldClock()` |
| **Frontier** | The historical compute of the largest training run each year. Rivals and the historical bot train on it. | `data/frontier.toml`, `frontierFlops()` |
| **Effective compute** | Training compute after technique multipliers. Effective N (parameters) and effective D (tokens) are the inputs to the scaling formula after technique and data-quality bonuses. | `compute_multiplier` |
| **Loss** | The hidden number from the scaling formula, lower is better. Never shown to players; they see the quality score. | `scalingLoss()` |
| **Serving capacity** | Tokens per second the serving share of the cluster can produce with the deployed model (2N FLOPs a token). | `servingCapacity()` |
| **Train share** | The train-vs-serve split: the share of the cluster given to training. The rest serves products. | `ClusterState.trainShare` |
| **Frontier quality** | The quality of a compute-optimal model on a month's frontier compute with every public technique. Prices and valuations compare models with it. | `frontierQuality()` |
| **Going price** | What the market pays for a model of a given quality in a month, in cents per billion tokens. Frontier quality costs $20 per million in 2020 and falls 0.8× a year; each 20 points behind the frontier is ten times cheaper (ADR 0011). | `goingPrice()` |
| **Investor milestone** | Something the lab must do to be offered a funding round: Fluent text (Series A), $1M of revenue in a month (B), a chat model (C), beating the rival (D). Each has a target date; reaching it later gives a smaller round (ADR 0013). | `Milestone`, `MILESTONES` |
| **Funding round** | Cash from investors for a share of the lab. The starting cash is the seed round; each milestone offers one more, which the player may take or leave. | `FundingRound`, `FinanceState.rounds` |
| **Stake** | The share of the lab the player still owns, and what it is worth: valuation × (1 − equity sold). Its value when the game ends is the score. | `stakeValue()` |
| **End of the game** | The game ends after December 2023 with a summary. "Keep playing" continues once, to the end of 2027. | `SimState.end`, `gameEnded` |
| **Cluster** | A set of racks joined by one interconnect tier that can run one training run or serve together. M1 has one abstract cluster of chips; racks arrive in M2. | `ClusterState` |
| **Era** | A span of years with its own time scale (how many game days a calendar month lasts). | `Era`, `data/eras.toml` |
| **Archetype** | A rival template (Research purist, Product shop...). Rivals in a run are randomized from archetypes. | `Rival`, `data/rivals.toml` |
| **Rival** | A computer-run lab in a game, made from an archetype with a fictional name. | `RivalState` |

## Engine terms

| Term | Meaning | In code |
|---|---|---|
| **Tick** | One fixed simulation step: 5 in-game minutes of the staff day. The sim only advances in whole ticks. | `TICKS_PER_DAY = 288` |
| **Game day** | 288 ticks. Staff work, take breaks and (later) commute on this cycle. | `ClockState.day`, `dayTick` |
| **Calendar month** | Advances separately from game days. Its length in ticks depends on the era and the player's time stretch. | `ticksPerMonth()` |
| **Speed** | How many ticks run per real second: 0 (paused), 1×, 2×, 4×. Lives in the runner, not in sim state. | `Speed`, `TICKS_PER_SECOND_AT_1X` |
| **Command** | A request to change sim state, scheduled for a tick. The only way in from outside. | `Command` |
| **Event** | A record of something that happened during a tick. Output only, never saved. | `SimEvent` |
| **Content** | Validated data loaded from TOML: base game and mods use the same loader. | `Content`, `loadContent()` |
| **Mod** | A folder of content files loaded after the base data. Entries with an existing id replace the base entry. | `loadContent(files)` |
| **Save** | A versioned, deflated JSON snapshot of `SimState`. | `saveGame()`, `loadGame()` |
| **Fingerprint** | A 64-bit hash used to compare saves and math output across machines and browsers. | `fingerprintBytes()` |
| **Spot** | A place on the map where a person can be: a desk seat or a break spot. | `Spot` |
| **String table** | All player-facing text for one language, looked up by key with `t()`. English is the base; translations fall back to it (ADR 0016). | `strings/en.ts`, `t()` |
| **Dock** | A panel column on the game page, docked to the map's left or right edge. The left dock runs the lab; the right one holds training, models and the market in tabs. | `Dock` in `App.tsx` |
