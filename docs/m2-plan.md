# M2 — Vertical slice plan

How the vertical slice gets built, step by step. Part of the [milestone plan](milestone-plan.md#m2--vertical-slice), which sets M2's scope and exit criteria. This page sets the order of work.

*Draft 1 · 29 Nov 2026 · week numbers count from M2's start; every duration is an estimate, re-planned at the week 6 checkpoint*

## Contents

1. [Goal](#1-goal)
2. [Where we start](#2-where-we-start)
3. [How we work](#3-how-we-work)
4. [Steps](#4-steps)
5. [Checkpoints and gates](#5-checkpoints-and-gates)
6. [Cut lines](#6-cut-lines)
7. [Risks](#7-risks)
8. [Open questions](#8-open-questions)

---

## 1. Goal

One polished slice, 2017–2023, that answers M2's question: **do the building and market halves feed each other?** A player who neglects the datacenter hits a model-size ceiling; a player who neglects the office loses staff; a product's success takes compute they wanted for training, and they feel it as a real choice.

M2 also has to answer the question M1 left open: **is the run loop fun on its own?** That is the week 6 outside playtest.

## 2. Where we start

| Part | State at the end of M1 |
|---|---|
| Sim | Deterministic, command-driven, save version 6 with migrations and fixtures. Training runs, post-training, research and the field clock, one abstract cluster, the API market, one rival, investor milestones, an end screen, run reports. |
| Balance | The historical bot hits its capability years. The internal replay found a research rush beats history by years, money never forces a round, Cheap to serve always wins, and research is unreadable ([replay results](prototype-round-2.md#9-results-of-the-internal-replay)). |
| Client | Two pages. `prototype.html` is the playable loop in plain panels. The main page is the M0 art style test: one fixed office and datacenter layout, staff walking on fixed aisles, no building and no game. |
| Art | Style guide version 0, approved inside the team, with a [direction for version 1](style-guide.md#direction-for-version-1-m2): a bit more toward a classic top-down building game. Gate G2 still needs outside reviewers. |
| Known holes | ML engineers are a weaker copy of researchers; chip memory and interconnect are ignored (the Gaming GPU beats Data GPU 1 and 2). |

## 3. How we work

- **Each step ends playable** on the one game page, so the project owner can play it before the next step starts.
- **Sim first, then view.** New systems land in `packages/sim` with tests, then get their interface.
- **Bots guard balance.** The historical bot runs in CI at every step. New systems teach it what to do (build racks, hire teams) rather than bypass them. Step 2 adds bots for the strategies the replay found.
- **Saves keep loading.** Every state change bumps `SAVE_VERSION` with a migration. A step that replaces a system (the abstract cluster, the fixed map) migrates old saves into a working starting layout.
- **The prototype panels become the interface** and are replaced one by one as their systems get real screens. The prototype page stays as a debug view until nothing uses it.
- **All player-facing text goes into string tables** from step 1 (localization readiness, milestone plan section 12).

## 4. Steps

### Step 1 — One game page (weeks 1–2)

The map and the loop on one page.

- The main page runs the full game: the map fills the screen and the prototype's panels dock around it (research, compute, planner, models, API, goals, money, log). New games start in 2017.
- The map still shows the fixed M0 layout, but it reflects the game: hired staff appear at desks, racks light up with the chips the lab owns.
- Small fixes from the replay: the API panel's "take offline" spacing, and a tidier Models actions column.
- String tables for all player-facing text.
- macOS and Linux builds in CI.

*Done when:* a new player opens one link and plays the whole loop with the map on screen.

### Step 2 — Balance from the replay (weeks 2–5)

Sim changes only, so the week 6 playtest tests a fair loop. Each change is checked by bots before it is felt by hand.

- **Research costs more ahead of the field clock.** A technique researched before its field year costs a multiple of its base cost that grows with how many years early it is (placeholder: ×2 per year). Pulling something one year forward stays a fair bet; three years is a huge one.
- **Every technique does something, or says it does nothing yet.** The techniques with no effect today get the effect their description promises where an existing system can carry it (cheaper post-training, cheaper preference data, API appeal, a small quality bonus). The ones that need later systems (staged release, open weights, tool protocols) are marked "No effect in this version".
- **Payoff tags say what things earn.** Capability tags show the API demand they add for the lab's best model ("Unlocks Code: about 3× API demand"). Stepping-stone techniques say what they lead to.
- **Quality earns its serving cost.** Quality wins market share more strongly, and a lead buys share before it buys a higher price (the price premium is capped lower). Repeating data costs more quality, so Cheap to serve hits the data wall sooner at scale.
- **Money bites.** Tuned only after the research change, since a later API already tightens money: early chip and data costs, salaries that rise with the era, or starting cash. The target is that a typical player takes Series A or B.
- **New bots:** a *research rush* bot (all cash into researchers, straight to the API) and a *serving-limited* bot that always picks Cheap to serve. CI fails if the rush bot beats the historical capability years by more than about a year, or if Cheap to serve beats Best quality on score.

*Done when:* the historical bot still hits its years, the rush bot no longer runs away, and the project owner's replay picks different plans for different reasons.

### Week 6 — Outside playtest of the loop

6+ people who play management games, 2017–2023, M1's exit criteria unchanged: most plan a second run differently from their first, and they can say why a run went badly. The map is on screen but not buildable yet.

**Stop or change:** if the run loop is still not fun, rework it before step 3. Map art production does not start on an unproven loop.

### Step 3 — Construct and Furnish (weeks 6–11)

The office becomes something the player builds.

- Player-built map in sim state: a plot of tiles, walls, rooms, doors and windows, with build costs. Old saves migrate into a starter office.
- Furnish mode: desks, chairs, whiteboards, coffee machines, plants, sofas, about 20 office items. Desks are where staff work; seats come from furniture, not a fixed list.
- A deterministic grid pathfinder replaces the fixed aisles.
- Office environment (light, temperature, noise, environment, food and coffee) feeds staff mood and effectiveness, and staff show it.
- **Style pass to version 1,** following the style guide's direction: walls that read as built, a site around the building, smaller people, the blueprint state for planned building. An outside look check closes **gate G2**.

*Done when:* a player builds a working office from an empty plot, and a cramped, dark or noisy office visibly slows research.

### Step 4 — The datacenter (weeks 11–16)

The abstract cluster becomes racks on the map.

- Datacenter mode: racks hold chips of one generation; network cabling joins racks into clusters in interconnect tiers. Runs train on one cluster, and a slow interconnect caps how many racks a run uses well.
- **Chip memory caps model size** (about 16 bytes per parameter to train), so datacenter chips matter. The planner and the run report show the limit.
- A site power cap, and air and liquid cooling. Chips turn power into heat; hot racks fail more and run slower, so overheating and node failures come from real racks instead of dice alone.
- SRE service staff repair failed nodes; their response time decides the time lost.
- Map overlays for heat, power and network, the main way to read the datacenter.
- About 20 datacenter items (racks, coolers, power panels, cable trays, liquid-cooling pipes) in the version 1 style.
- Performance baseline: 60 FPS at 4× with 80 staff and 200 racks on the minimum-spec machine.

*Done when:* a player who ignores the datacenter hits a model-size ceiling, and the bots build racks to keep up with the frontier.

### Step 5 — People and teams (weeks 16–20)

- Every role has a job and earns its salary: ML engineers cut loss spikes and speed up post-training, infra engineers raise training efficiency, data specialists run data work, product staff improve products.
- Skills and specializations, 10 traits, needs including compute access, a hiring pool with salaries that rise in the chat era.
- Teams with leaders, assigned to research, runs and products. Cleaners and SRE as service staff.
- The character generator grows to the version 1 parts library (smaller bodies, more variety).

*Done when:* a player who ignores the office loses staff (playtest telemetry confirms it), and team makeup matters for big runs.

### Step 6 — Products, market and words (weeks 20–23)

- Chat app with subscriptions next to the API. Serving capacity shared between them.
- Three rivals from archetypes (Research purist, Product shop, Big-tech incumbent).
- Data sources and filtering as scoped (web crawl, code, books, preference data).
- **Writing pass:** trait descriptions, staff thoughts, about 60 news headlines and event texts. Tone review.
- **"Transformer day"** onboarding scenario: start 2017, one idea at a time.

*Done when:* a product's success takes compute the player wanted for training, and the first hour teaches itself.

### Step 7 — Slice playtest and review (weeks 23–26)

- External playtest: 10+ people, 2-hour sessions, telemetry from their saves (week 24).
- Fixes from it, then the review week: retrospective, plan update, go / change / stop call, and a save fixture for the milestone.

## 5. Checkpoints and gates

| Week | What | Blocks |
|---|---|---|
| 2 | One game page playable (step 1) | Step 2 |
| 6 | **Outside playtest of the loop** (M1's question) | Step 3 and all map art |
| 8 | **Gate G1, slice part:** the 20 slice techniques' field years checked against primary sources | Content lock for the slice |
| 11 | **Gate G2:** outside look check of the version 1 style | Datacenter art in step 4 |
| 14 | Store art commissioned from the freelance illustrator (month 4) | Store page at the end of M2 |
| 16 | Performance baseline met | Step 5 |
| 24 | External slice playtest | Review week |
| 26 | Review week | M3 |

G1 is designer work that runs alongside steps 2 and 3.

## 6. Cut lines

If M2 runs late, these move to M3, in this order. Exit criteria are never cut.

1. Subscriptions (the chat app sells by tokens only).
2. Liquid cooling (air only, with a lower density limit).
3. The third rival.
4. Furniture count: 20 office and 20 datacenter items down to 12 each.

## 7. Risks

| Risk | Mitigation |
|---|---|
| The week 6 playtest says the loop is not fun | That is what the checkpoint is for. Step 3 waits; a change round replaces it. No art is lost, because art production starts after week 6. |
| Replacing the abstract cluster with racks breaks the balance just tuned in step 2 | The bots build racks from step 4 on, and the historical bot's capability years are a CI test throughout. |
| The style direction drifts into imitation | The style guide names qualities, not assets. Every version 1 change is shown side by side with version 0, and G2 reviewers judge it as its own game. |
| Pathfinding and 200 racks cost too much frame time | The sim runs in a worker; racks are simulated in groups; the performance baseline is a gate at week 16. |
| Save migrations from the fixed map get hard | Old saves migrate into a fixed starter layout instead of reproducing the old one. |

## 8. Open questions

- **Start year for the slice.** The milestone plan says 2017. The replay found 2017–2019 can feel empty without a rush; contracts and classic NLP products would fill it, but they are M3 scope. Revisit at week 6.
- **Does the prototype page survive** as a debug view after step 1, or go once the main page covers it? Step 1 keeps it: it shares every panel with the game page, so it costs nothing to keep for now.
- **Score.** Is the value of the player's stake still the right headline once money is tight, or should beating rivals count?
