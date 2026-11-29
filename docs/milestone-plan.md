# Scaling Law — Milestone Plan

How Scaling Law goes from a design document to a shipped game. This plan turns section 20 of the [game design document](llm-lab-gdd.md) into milestones with scope, deliverables, exit criteria and decision deadlines.

*Draft 3 · 29 Nov 2026 · M1 closed, M2 scope updated from the prototype replay · every date and duration is an estimate under the assumptions in section 1, to be re-planned at the end of each milestone*

## Contents

1. [Assumptions](#1-assumptions)
2. [Technical foundations](#2-technical-foundations)
3. [Milestones at a glance](#3-milestones-at-a-glance)
4. [M0 — Foundations](#m0--foundations)
5. [M1 — Prototype](#m1--prototype)
6. [M2 — Vertical slice](#m2--vertical-slice)
7. [M3 — Alpha](#m3--alpha)
8. [M4 — Early Access launch](#m4--early-access-launch)
9. [M5 — Beta (Early Access updates)](#m5--beta-early-access-updates)
10. [M6 — 1.0](#m6--10)
11. [After 1.0](#after-10)
12. [Cross-cutting tracks](#12-cross-cutting-tracks)
13. [Decision gates](#13-decision-gates)
14. [Risk register](#14-risk-register)
15. [Changes from the GDD](#15-changes-from-the-gdd)

---

## 1. Assumptions

| | |
|---|---|
| **Core team** | 2 engineers (one simulation, one client and tools) and 1 designer who also writes the content data and all in-game text. **No artist.** |
| **Outside help** | A freelance illustrator for store art and the logo (end of M2), licensed music and sound libraries (M3), contract QA from M4. |
| **Starting point** | No code. The repo holds the GDD and the Software Inc. study. |
| **Start date** | 7 Dec 2026 |
| **Release model** | Early Access after Alpha, then 1.0. This is the normal path for deep building tycoons and lets players test the long arc we cannot playtest enough ourselves. |
| **Platforms** | Windows first. macOS and Linux builds from the vertical slice onward, so platform bugs never pile up. A web build for playtests from M1. |

If the team is smaller, the milestone order stays the same and the durations stretch. Scope is cut by removing items marked *(cut line)* in each milestone, never by skipping exit criteria.

---

## 2. Technical foundations

These decisions are made now so that M0 can start. Each one gets a short decision record in `docs/adr/` during M0.

| Decision | Choice | Why |
|---|---|---|
| **Language** | TypeScript everywhere: sim, client and tools | One language for the whole team, fast iteration, a large library ecosystem. |
| **Simulation core** | A pure TypeScript package, `@scaling-law/sim`, with no rendering or DOM code. It runs in a Web Worker in the game and in Node for tests and bots. | Runs headless for tests, balance bots and the prototype. Keeps the option of lockstep multiplayer and server-side tools. |
| **Map rendering** | PixiJS for the 2D top-down office and datacenter | The art direction is 2D (below). PixiJS batches thousands of sprites, which covers late-game rack counts. |
| **Interface** | React, with a charting library for loss curves and market charts | Most of the game is interface. Tables, charts, tooltips, localization and accessibility come almost free in HTML. |
| **Desktop shell** | Electron, with steamworks.js for Steam features | One bundled browser engine on every platform, so rendering and math behave the same everywhere. Tauri was rejected because it uses each system's own web view, which varies too much (Linux especially). |
| **Web build** | The same client served as a web page | Playtests by link from M1, and a browser demo for marketing later. |
| **Art direction** | 2D top-down, flat vector shapes, limbless characters assembled from code-varied parts (details in section 12) | The team has no artist. This is a look programmers and a designer can produce at a consistent, finished quality. |
| **Determinism** | Fixed tick, seeded PRNG, no `Math.random`, and our own `exp`, `log`, `pow` and trig functions inside the sim (built-in ones can differ between browser engines). Money is integer cents in plain numbers, exact up to about $90 trillion, with an overflow check in debug builds. | Required for replays, save repro, balance bots and later multiplayer. Retrofitting determinism is much harder than starting with it. |
| **Content format** | Plain-text TOML files under `data/`, one file per content type (techniques, chips, capabilities, data sources, traits, rivals, eras) | The GDD's main lesson from Software Inc.: all content in data. TOML allows comments, which modders and the designer both need. The same loader reads base game and mods. |
| **Save format** | Versioned, compressed snapshot of sim state, with migration functions per version | Early Access players keep saves across updates. Migrations are tested in CI against a library of saved games. |
| **Sim and view separation** | The view reads sim state and sends commands. It never changes sim state directly. | Same command stream works for UI, bots, tests, replays and multiplayer. |
| **Repository** | One git repo as a pnpm workspace (layout below) | Small team, shared code, one CI pipeline. |

### Planned project layout

```text
packages/sim/      simulation core (no rendering or DOM code), with its tests
packages/client/   PixiJS map, React interface, audio; builds for web and desktop
packages/desktop/  Electron shell, file saves, Steam integration
tools/             headless runner, balance bots, data validator, field-clock checker
data/              base content in TOML (also the first "mod")
art/               vector source files and the character parts library
docs/              GDD, this plan, ADRs, glossary, style guide
```

---

## 3. Milestones at a glance

| Milestone | Window (estimate) | Length | Question it answers |
|---|---|---|---|
| **M0 Foundations** | Dec 2026 | 3 weeks | Can we build, test and ship a build every day? |
| **M1 Prototype** | Jan – Feb 2027 | 8 weeks | Is planning and running a training run fun on its own? |
| **M2 Vertical slice** | Mar – Aug 2027 | 6 months | Do the building and market halves feed each other? |
| **M3 Alpha** | Sep 2027 – May 2028 | 9 months | Does the whole 2011–2027 arc hold up across a long save? |
| **M4 Early Access launch** | Jun – Aug 2028 | 3 months | Can strangers learn it, and will they keep playing? |
| **M5 Beta (EA updates)** | Sep 2028 – Apr 2029 | 8 months | Is there enough game before 2011 and after the present? |
| **M6 1.0** | May – Sep 2029 | 5 months | Is it finished, balanced and teachable? |
| **Post-1.0** | Q4 2029 onward | | Multiplayer, history updates, DLC |

```mermaid
gantt
    title Scaling Law milestones (estimates)
    dateFormat YYYY-MM-DD
    axisFormat %b %Y
    section Pre-production
    M0 Foundations        :m0, 2026-12-07, 3w
    M1 Prototype          :m1, after m0, 8w
    section Production
    M2 Vertical slice     :m2, after m1, 26w
    M3 Alpha              :m3, after m2, 39w
    section Release
    M4 Early Access       :m4, after m3, 13w
    M5 Beta updates       :m5, after m4, 34w
    M6 1.0                :m6, after m5, 21w
```

Every milestone ends with a **review week**: a playtest, a written retrospective, an update to this plan and an explicit go / change / stop call. Durations above include that week.

---

## M0 — Foundations

**Goal:** an empty project that builds, tests and packages itself.

### Deliverables

- Git repository with the layout from section 2, a `README`, a `CLAUDE.md`/contributor guide and the first ADRs.
- Sim package skeleton: fixed-tick clock, seeded PRNG, deterministic math functions, command queue, event bus, integer-cents money type, save/load of an empty state.
- TOML content loader with schema validation and clear error messages (file, line, field). A `tools/validate-data` command that CI runs.
- Client that runs the sim in a Web Worker, shows the in-game date and runs pause / 1× / 2× / 4×, both as a web page and inside Electron.
- **Art style test** (gate G2): one office room and one rack row drawn in the chosen style, with 5 generated staff moving between desks. This becomes version 0 of the style guide.
- CI on every push: build, unit tests, data validation, a deployed web build and a Windows Electron build.
- A **glossary** (`docs/glossary.md`) fixing terms used in code: run, technique, capability, field year, effective compute, serving capacity, cluster.

### Exit criteria

- A clean checkout builds and runs the tests with one command.
- The same seed and command list produce byte-identical saves on two machines and in two browser engines (Chromium and Firefox).
- CI produces a runnable Windows build and a web build anyone on the team can open by link.
- The art style test settles gate G2, or a second variant is tried in the first two weeks of M1.

---

## M1 — Prototype

**Goal:** answer the GDD's first question — *is planning and running a training run fun on its own?* — before any building or art.

The prototype UI is a plain React debug interface with no map, and will be thrown away. It ships as a web page, so playtesters only need a link. The sim code it runs on is kept but may be rewritten freely.

### Scope

- **Scaling formula** (GDD §9) with technique multipliers on effective N and D, data quality on effective D, and the 6ND compute rule.
- **Run planner** with the knowledge-gated interface: vague estimate → loss curve after *Scaling laws* → suggested N/D after *Compute-optimal scaling*.
- **Training run** with a live loss curve, checkpoints, and the six run events (node failure, loss spike, data bug, overheating, power cap, eval surprise), driven by abstract numbers instead of a real datacenter.
- **Capabilities** from loss thresholds + techniques + data, for 4 capabilities: fluent text, instruction following, chat, code.
- **Train-vs-serve split** with one product (API), token price deflation and one cluster.
- **One rival** that trains on the historical compute curve.
- **Research** as a simple queue over the 20 vertical-slice techniques, with publish or keep secret.
- **Cash** as a single monthly burn number with one funding round.

### The calibration problem to solve first

With the GDD's starting constants, loss at the compute-optimal point is compressed late in the history (my calculation from the Chinchilla formula):

| Year (frontier compute) | FLOPs | Loss |
|---|---|---|
| 2017 | 1e18 | 3.54 |
| 2018 | 1e20 | 2.61 |
| 2019 | 1e21 | 2.34 |
| 2020 | 3e23 | 1.96 |
| 2023 | 2e25 | 1.84 |
| 2025 | 1e26 | 1.80 |

From 2020 to 2025, compute grows about 300× while loss moves only 0.16. If loss thresholds 2 and 3 (code, reasoning) live in that narrow band, tiny balance changes swing capabilities by years, and raw loss is a poor number to show players. The prototype must pick and test one of these fixes:

1. Show players a **quality score** based on reducible loss on a log scale, and keep raw loss internal.
2. Make late capabilities depend mostly on **techniques and data**, with loss as a minimum bar only.
3. Re-fit the constants to spread the curve, giving up the link to the published fit.

My starting bet is option 1 plus option 2. The decision is recorded as an ADR.

### Deliverables

- Spreadsheet model of the formula and the historical compute curve (`tools/calibration.xlsx`), used before any code to place thresholds.
- Web prototype, playable by link, that plays 2017–2023 in about 45 minutes.
- **Historical bot**: a headless player that follows the real history (spends like the real frontier, researches techniques at their field years). It runs in CI and reports the year each capability unlocks. This becomes the main balance regression test for the rest of the project.
- Playtest notes from at least 6 people outside the team who play management games.

### Exit criteria

- The historical bot unlocks chat in 2022 ± 1 year and code in 2021 ± 1 year with default settings.
- At least 4 of 6 playtesters, unprompted, plan a second run differently from their first.
- Playtesters can explain why a run went badly after it happened.
- **Stop or change if not met:** if the run loop is not interesting without the building game around it, rework it (more decisions during the run, fewer before) and repeat a 4-week prototype before M2. Do not start art production on an unproven core loop.

### Round 2

The first internal play-through found the loop hard to read and without goals. [Prototype round 2](prototype-round-2.md) plans the fixes: investor milestones and an end screen, post-training as its own step, outcome-first run recipes, visible research payoff, and a quality-based API economy. Outside playtests wait for it.

### Outcome

*Closed 29 Nov 2026, about a week before the planned start date, with the exit criteria only partly met.*

- **Met:** the historical bot unlocks code in April 2021 and chat in January 2022; gate G0 is settled (ADR 0010); the internal replay of round 2 post-trained unprompted, used the plans and reached the end screen.
- **Not met:** no outside playtests were run. The internal replay showed the loop reads, but does not balance: a research rush beats history by years, money never forces a funding round, one plan always wins, and most research has no visible effect ([replay results](prototype-round-2.md#9-results-of-the-internal-replay)).
- **Decision (project owner):** move on to M2 instead of a third prototype round. The balance findings land in systems M2 rebuilds anyway, so they move into M2's scope, and **M2 opens with them**. The outside playtest moves to **M2 week 6**, on the merged game page and before map art production starts, so the stop-or-change question from this milestone is still asked before the expensive work. The step-by-step plan is in [M2 plan](m2-plan.md).

---

## M2 — Vertical slice

**Goal:** one polished, representative slice that proves the building game and the market feed each other. Matches GDD §20: 2017–2023, one office, one datacenter room, base and chat models, API and chat app, 3 rivals, 20 techniques.

### Scope

| Area | In the slice | Out of the slice |
|---|---|---|
| **Building** (§6) | Construct and Furnish modes, office environment (light, temperature, noise, environment, food), Datacenter mode with racks, interconnect tiers, a power cap and air/liquid cooling | Grounds mode, substations, power contracts, security |
| **Employees** (§7) | Researcher, ML Engineer, Infra Engineer, Data Specialist, Product. Skills, 10 traits, needs including compute access, salary, hiring. Every role earns its salary: ML Engineers get their GDD job (fewer loss spikes, faster post-training) instead of a weaker copy of research points, and Product staff get a real effect | Equity, poaching, friendships, Policy/Safety and Go-to-market roles |
| **Teams** (§8) | Teams with leaders, assigned to research, runs, products. SRE and cleaner service staff | Research directors, HR delegation |
| **Models** (§9) | Base and chat models, full development phases, run events tied to the real datacenter (failures from rack heat, power throttling) | Distillation, other model types |
| **Data** (§10) | Web crawl, code, books, preference data, filtering | Synthetic and user data, data wall, lawsuits |
| **Research** (§11) | The 20 techniques with field years 2017–2023, publish or keep secret, Historical mode. Researching ahead of the field clock costs more the further ahead it is, so a research rush is a gamble, not a free win. Every technique has a real effect or says it has none, and payoff tags say what capabilities earn and what a technique leads to | Patents, Divergent mode, open weights *(cut line: open weights can move in)* |
| **Products** (§12) | API and chat app, price per token and subscriptions, deflation, serving capacity, the train-vs-serve slider. Quality wins enough market that Best quality is worth its serving cost, and an early lead buys market share before it buys a higher price | Marketing, launches, enterprise |
| **Compute** (§13) | Data GPU 2, Tensor core GPU, Gen 5, Gen 6. Buy or rent. Chip memory caps model size (about 16 bytes per parameter for training) and the interconnect tier limits how far a cluster scales, so datacenter chips beat cheap ones where it matters. Today only speed, power and price count, which makes the Gaming GPU better than Data GPU 1 and 2 | Supply queues, cloud deals, custom chips |
| **Market** (§14) | 3 rivals (Research purist, Product shop, Big-tech incumbent), seed to Series B funding through investor milestones. Money is tight enough that Series A or B is worth taking | Takeovers, IPO |

The 20 techniques are exactly the appendix entries from 2017 to 2023 (Transformer through Direct preference optimization). Code models and image-text models appear only as capabilities on the chat model, not as separate model types.

### Deliverables

- Office and datacenter tile sets and about 40 furniture and rack items in the style guide's flat vector style, drawn by the team.
- **Character generator**: limbless staff assembled from body, head, hair, skin tone and accessory parts, with shirt colour by role. They slide with a small bob, so no animation frames are needed.
- **Map overlays** for heat, power and network coverage, the main way players read the datacenter.
- **Writing pass** for the slice: trait descriptions, staff thoughts, about 60 news headlines and event texts.
- **Store art** from a freelance illustrator: Steam capsule images, key art and logo, commissioned in month 4 so they are ready for the store page.
- UI for the run planner, live loss curve, cluster view, train-vs-serve slider, hiring and product pages.
- A first-hour onboarding scenario: "Transformer day" (start 2017, one idea at a time).
- **Outside playtest of the core loop in week 6** (6+ people who play management games), with M1's exit criteria, on the merged game page with the balance fixes in. If the run loop is still not fun, the stop-or-change rule from M1 applies before map art production starts.
- Field-clock check for the 20 slice techniques against primary sources (gate G1, slice part).
- macOS and Linux builds in CI.
- Performance baseline: 60 FPS at 4× speed with 80 staff and 200 racks on the minimum-spec machine.

### Exit criteria

- External playtest (10+ people, 2-hour sessions): most players hit a moment where a product's success takes compute they wanted for training, and describe it as a real choice.
- Players who neglect the datacenter hit a model-size ceiling; players who neglect the office lose staff (GDD §6 design read), confirmed by telemetry from playtest saves.
- The slice is good enough to show publicly (store page, trailer capture, wishlist start).
- Saves from the start of the slice load at the end of it through migrations.

---

## M3 — Alpha

**Goal:** the whole real history from 2011 to 2027 is playable end to end, feature-complete for Early Access.

### Scope

- **Eras:** 2011 start (default) through 2027, with the time-scaling table from GDD §5. Garage and research-startup stages: contracts, classic NLP systems, translation, speech and embedding models.
- **Full real-history technique tree** from the appendix (2011–2025 entries), with field-clock data verified (gate G1).
- **Model types:** all except speculative ones. Distillation. Open weights.
- **Data:** all 8 sources, the data wall, synthetic data with quality collapse, licensing deals, copyright lawsuits.
- **People:** all 7 roles, all 21 traits, equity, poaching, friendships, research directors, HR delegation.
- **Products:** contracts, licensed systems, API, chat app, coding assistant, enterprise platform, agents. Marketing, hype, launches, leaderboards.
- **Compute:** all 7 bought chip generations, supply queues, cloud deals.
- **Market:** all rival archetypes except National lab, full funding ladder, investor milestones, board control, takeovers and acqui-hires.
- **Trust:** public trust and regulator attention meters, incidents, red-teaming, release policies, weight theft and security.
- **Digital workers** for the real-history capabilities: coding assistant, coding agent, ops agent, eval agent, data generator. Oversight and review.
- **Goals:** tasks and rewards, yearly awards, the Market victory track.
- Grounds mode, substations and power contracts.
- Audio: licensed music per era, UI and ambient sound from sound libraries.
- Writing for every era: headlines, paper titles, event texts and staff thoughts.

### Deliverables

- Content data complete for the real history, validated in CI.
- Historical bot extended to 2011–2027 and two more bots: a "datacenter neglect" bot and an "all-in on product" bot, so balance regressions show up as failing tests.
- Long-save test: a full 2011–2027 run at max speed in CI every night, checking for crashes, money overflow, save size and tick time.
- Performance target: 60 FPS at 4× with 400 staff and 2,000 racks (racks simulated in groups, GDD §19).
- Endgame theme decided (gate G3) so the speculative tree can be written in M5.

### Exit criteria

- 10 external players finish a 2011–2027 run (about 15–20 hours). No more than a third stall in the same stage.
- The snowball check: in bot runs and playtest saves, cash-on-hand growth in 2025–2027 stays inside a target band (deflation, salaries, power limits and regulation are doing their job).
- Zero known crash bugs; no save corruption across 50 nightly long-save runs.
- *(Cut line, in this order if late: agents product, weight theft, takeovers, enterprise platform. Each moves to M5.)*

---

## M4 — Early Access launch

**Goal:** ship to paying players with a game that is fun for its first 20 hours and honest about what is missing.

### Deliverables

- Tutorial campaign of 3 short scenarios ("Garage 2011", "Transformer day", "Catch up after the chat boom"), plain-language tooltips for every technical term (GDD §19: too technical).
- Settings, key rebinding, UI scale, colour-blind-safe charts.
- Crash reporting and opt-in anonymous telemetry (stage reached, time per stage, quit points).
- Steam store page, trailer, EA roadmap page that mirrors M5 and M6.
- Save compatibility promise: saves from EA launch load in every later update.
- Mod loading for data mods (the base game already uses the same loader); public data-format docs.
- A legal pass on names: no real labs, chips, models or people in data or art (GDD §19: real names).

### Exit criteria

- A cold-start player (no briefing) trains and ships a first model within 45 minutes in 8 of 10 tests.
- No known crash in the first 10 hours on any platform.
- Launch checklist complete: store build, rating questionnaire, support channel, known-issues list.

---

## M5 — Beta (Early Access updates)

**Goal:** fill both ends of the history and the strategic layer, delivered as 3 Early Access updates about 10 weeks apart.

| Update | Contents |
|---|---|
| **EA update 1 — "Power and chips"** | Own power plants, custom accelerator design editor and fab contracts (§13), compute rental product, regulation events and export controls, National lab rival |
| **EA update 2 — "Beyond"** | Speculative technique tree after 2027 (shaped by gate G3), autonomous research and research agents, long-horizon agents, Research and Trust victory tracks, endgame |
| **EA update 3 — "Whole history"** | 1990 prologue start, statistical NLP era, Divergent history mode, patents, IPO, the remaining scenarios ("Open-weights insurgent", "Compute crunch 2023", "Regulated future"), scripted-event mods in sandboxed JavaScript, Workshop support |

### Exit criteria

- Telemetry shows the post-2027 era is played, not quit: most players who reach 2027 continue for 5+ more in-game years.
- The 2011–2017 stretch is fun on its own (GDD §19: short history): players starting in 2011 do not quit before 2017 at a higher rate than in other stages.
- Every content type in the GDD's data model is moddable and documented.

---

## M6 — 1.0

**Goal:** finish, balance and polish. No new systems.

### Deliverables

- Balance pass driven by EA telemetry and the bot suite, with every difficulty slider tested.
- Localization: French, German, Spanish, Brazilian Portuguese, Simplified Chinese, Japanese (text is externalized from M2 so this is translation, not engineering).
- Accessibility pass, Steam Deck verification.
- A "history update" pipeline (GDD §19): field-clock data reviewed and extended to the release year, with a documented yearly process.
- Performance at the high end: 60 FPS at 4× with 1,000 staff and 10,000 racks on recommended spec.

### Exit criteria

- No open crash or save-loss bugs; under 1% crash rate per session in the last EA update.
- A full 2011–2040 run is completable with all victory tracks reachable.
- Review-week call: ship.

---

## After 1.0

- **Multiplayer (1.1):** co-op and competitive for up to 4 labs on one shared market and field clock (GDD §17). The sim has been deterministic and command-driven since M0, so this is lockstep networking, lobbies and desync tooling, not a rewrite. Estimate 6 months.
- **Yearly history updates:** new techniques, chips and events as the real field moves.
- **Expansions:** candidates are a hardware/fab expansion and a "national labs" political layer. Decided from player data after 1.0.

---

## 12. Cross-cutting tracks

These run through every milestone instead of belonging to one.

| Track | What it covers | When it starts |
|---|---|---|
| **Balance tooling** | Spreadsheet model (M1), historical and strategy bots in CI (M1 on), telemetry dashboards (M4 on) | M1 |
| **Content pipeline** | TOML schemas, validator, field-clock checker that compares data against the appendix | M0 |
| **Save compatibility** | Versioned saves, migrations, a library of saves from every milestone tested in CI | M0, promised from M4 |
| **Performance** | Budgets per milestone (staff, racks, rivals at 4×), profiling builds, grouped rack simulation | M2 |
| **UX and teaching** | Plain names in the UI, tooltips, knowledge-gated planner, onboarding scenarios | M1 (planner), M2 (onboarding) |
| **Art (no artist)** | 2D top-down flat vector style. Characters from a parts library varied by code. Furniture and racks as simple shapes drawn in a vector editor. Icons from an open icon library, credited where the licence asks. AI-generated images only for placeholders and style exploration, never in shipped builds (Steam requires a disclosure, and some players avoid games that carry one). Paid freelance work only for store art and the logo. | M0 (style test) |
| **Writing** | Trait descriptions, staff thoughts, news headlines, paper titles, event texts and the event log. This is where the game's personality lives, in place of animation. | M1 |
| **Audio** | Licensed music libraries and sound packs for Early Access. A composer is optional for 1.0. | M3 |
| **Localization readiness** | All player-facing text in string tables from day one | M2 |
| **Tone review** | Joke traits and events checked so they stay affectionate and the game takes no side on AI policy (GDD §15) | M2 |

---

## 13. Decision gates

Open questions from the GDD with a deadline, so they do not block work later.

| Gate | Question | Decide by | Blocks |
|---|---|---|---|
| **G0** | Loss calibration: how capabilities map to loss, and what the player sees (M1 section) | End of M1 | All capability and planner work in M2 |
| **G1** | Field clock verified against primary sources. Slice techniques first, then all real-history entries (GDD sources note: especially 2024–2025) | Slice part: M2 week 8. Full: M3 month 3 | Content lock for M2 and M3 |
| **G2** | Art style details: palette, line weight, character parts, tile scale. The direction (2D top-down, no artist) is already decided; the gate is people outside the team saying the style test looks finished, not like placeholder art. | End of M0 | All map art and the client renderer |
| **G3** | Endgame theme: race to automated research, trust-and-oversight track, or both (GDD §19) | M3 month 6 | Speculative tree in M5 |
| **G4** | Price and Early Access plan: EA price, 1.0 price, what is promised on the roadmap | M3 month 8 | M4 store page |
| **G5** | Multiplayer go / no-go for 1.1 | M6 review week | Post-1.0 plan |

My current leaning on G3 is "both": the race to automated research as the engine, with trust and oversight deciding whether the run counts as a win. That matches the GDD's late-game theme of how much to trust what you built.

---

## 14. Risk register

| Risk | Likelihood | Impact | Mitigation | Owner milestone |
|---|---|---|---|---|
| Core run loop is not fun without the building game | Medium | Very high | M1 prototype, then an outside playtest in M2 week 6 with M1's stop/change criteria, before map art production | M1, M2 |
| Loss compression makes capability balance fragile | High | High | Gate G0, quality score, historical bot in CI | M1 |
| Too technical for players outside AI | High | High | Plain names, tooltips, knowledge-gated UI, onboarding scenarios, cold-start tests in M4 | M2–M4 |
| Late-game snowballing | Medium | High | Deflation, salaries, power limits, regulation; snowball band checked by bots | M3 |
| Performance with thousands of racks and many rivals | Medium | High | Grouped rack simulation, sim in a Web Worker, typed arrays for hot data, budgets from M2, nightly long-save runs | M2–M6 |
| No artist: the game looks unfinished, which hurts wishlists and reviews | High | High | A style chosen for what the team can make well, style test in M0, an outside look check at every review week, paid store art | M0, M2 |
| Electron size, memory and the Steam overlay | Medium | Low | Test the Steam overlay and Steam Deck from M2; the overlay is optional | M2 |
| Scope creep from the GDD's breadth | High | High | Cut lines per milestone, Beta split into 3 EA updates, multiplayer after 1.0 | All |
| Real-name or IP problems | Low | High | Fictional names only, legal pass in M4 | M4 |
| Field-clock facts wrong or dated | Medium | Medium | Gate G1, history-update pipeline | M2, M6 |
| The real AI field moves during development | High | Medium | Field clock is data; yearly history updates are planned work, not a surprise | M6+ |
| Save breakage in Early Access | Medium | High | Versioned saves and migration tests from M0 | M0, M4 |

---

## 15. Changes from the GDD

This plan follows GDD §20 with six changes, made as the project owner:

1. **Added M0 Foundations.** The GDD starts at the prototype. Determinism, a data loader and CI are cheaper to build first than to retrofit.
2. **Added Early Access between Alpha and Beta.** The GDD's Beta content (1990 prologue, speculative era, chips, power, regulation, scenarios, modding) ships as three EA updates instead of one closed milestone.
3. **Moved multiplayer from 1.0 to 1.1.** It is the most expensive item on the list and the least necessary for the single-player game to work. The deterministic, command-driven sim keeps the door open.
4. **Added the loss-calibration problem to the prototype.** The GDD's starting constants put 2020–2025 models within 0.16 of each other in loss, which needs a design answer before the planner UI is built.
5. **A TypeScript web stack instead of a native engine.** Most of the game is interface, players build every level so a scene editor adds little, and a web build gives playtests by link.
6. **A 2D look the team can make without an artist.** The GDD did not set a visual style. This plan sets one that fits the team, and moves personality from animation into writing. GDD items that assumed 3D art (cutaway walls, a 3D camera, a furniture model editor) become 2D equivalents: wall toggles, a top-down camera, and furniture defined by shape and colour settings.
