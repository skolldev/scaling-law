# Glossary

Terms used in code, data and design documents. Use these names in identifiers, UI text and discussion. If a term needs to change, change it here first.

## Game terms

| Term | Meaning | In code |
|---|---|---|
| **Run** | One training run of a model, from planned spec to final checkpoint. Has a compute budget, a live loss curve and run events. Not a "job" or "experiment". | `Run` (M1) |
| **Technique** | A research result that changes what a lab can do: a formula multiplier, a new capability, a model type or a UI unlock. Researched, published or kept secret. | `Technique`, `data/techniques.toml` |
| **Capability** | Something a trained model can do (fluent text, chat, code...). Appears when techniques, data and loss all meet their requirements. Plays the role of features in Software Inc. | `Capability`, `data/capabilities.toml` |
| **Field year** | The year a technique becomes public at the latest in Historical mode. The list of field years is the **field clock**. | `Technique.field_year` |
| **Effective compute** | Training compute after technique multipliers. Effective N (parameters) and effective D (tokens) are the inputs to the scaling formula after technique and data-quality bonuses. | `compute_multiplier` |
| **Loss** | The hidden quality number from the scaling formula, lower is better. What players see is decided at gate G0. | `scalingLoss()` |
| **Serving capacity** | Compute set aside to answer product requests. Competes with training compute (the train-vs-serve split). | M1 |
| **Cluster** | A set of racks joined by one interconnect tier that can run one training run or serve together. | M2 |
| **Era** | A span of years with its own time scale (how many game days a calendar month lasts). | `Era`, `data/eras.toml` |
| **Archetype** | A rival template (Research purist, Product shop...). Rivals in a run are randomized from archetypes. | `Rival`, `data/rivals.toml` |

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
