# Scaling Law — Game Design Document (working title)

A tycoon game about building an AI lab, from a two-person NLP startup in 2011 to a frontier lab that trains the models running half the economy. You build the office and the datacenter, hire and keep the researchers, plan and run training runs, ship models into a simulated market, and over time hand more and more of the lab's work to the models you trained.

*Draft 1 · 29 Nov 2026 · an original design in the building-plus-market tycoon genre, adapted from a study of Software Inc. ([software-inc-gdd.md](software-inc-gdd.md)) · every number in this document is a proposal for balancing, not a measurement*

## Contents

1. [Overview](#01-overview)
2. [Design pillars](#02-design-pillars)
3. [Player arc](#03-player-arc)
4. [Core loops](#04-core-loops)
5. [Setup, time and goals](#05-setup-time-and-goals)
6. [Building the lab and the datacenter](#06-building-the-lab-and-the-datacenter)
7. [Employees](#07-employees)
8. [Teams, leaders and staff](#08-teams-leaders-and-staff)
9. [Making models](#09-making-models)
10. [Data](#10-data)
11. [Research and publishing](#11-research-and-publishing)
12. [Products, pricing and serving](#12-products-pricing-and-serving)
13. [Compute and chips](#13-compute-and-chips)
14. [Market and finance](#14-market-and-finance)
15. [Safety, trust and regulation](#15-safety-trust-and-regulation)
16. [Delegation and automation](#16-delegation-and-automation)
17. [Multiplayer and modding](#17-multiplayer-and-modding)
18. [What makes it fun](#18-what-makes-it-fun)
19. [Risks and open questions](#19-risks-and-open-questions)
20. [Scope and milestones](#20-scope-and-milestones)
21. [Appendix: the field clock](#21-appendix-the-field-clock)
- [Sources and confidence](#sources-and-confidence)

---

## 01. Overview

Scaling Law combines three kinds of game, like Software Inc. does: a free-form building game, a people simulation and a market simulation. It changes what each one is about:

- **The building game has two sites.** The office is where people work, and the datacenter is where the compute lives. The datacenter, with its power, cooling and networking, becomes the main spatial puzzle once training runs get big.
- **The market follows the history of language models.** Statistical NLP, neural networks, transformers, chat assistants, reasoning models and agents arrive in roughly the order they did in reality. You can get to each of them first.
- **Research is a core loop.** In Software Inc. features unlock on fixed dates. In the history of LLMs, labs made the breakthroughs, so here your researchers can discover attention, scaling laws or instruction tuning before the rest of the field.

### Fact sheet

| | |
|---|---|
| **Working title** | Scaling Law |
| **Genre** | Management, building and economy sim |
| **Inspirations** | Software Inc., Prison Architect, The Sims, Factorio (datacenter layout), Game Dev Tycoon |
| **Target platforms** | Windows, macOS, Linux |
| **Modes** | Sandbox, scenario campaign, co-op and competitive multiplayer for up to 4 (later) |
| **Default start** | 2011. Optional 1990 "whole history" start and 2017 "transformer" start. |
| **Session length** | Long. A full 2011–2040 run is about 300 in-game days. |

### High concept

Build the lab, hire the minds, train the models, win the market. Then let your models start doing the work. Every system feeds the next. Good people and a good datacenter give you good training runs, good models bring revenue and funding, and the money buys more people and more compute.

### Audience

- Players of slow, deep management sims who like systems that interlock.
- Builders who enjoy layout puzzles, now with heat, power and network constraints.
- People who work in or follow AI and would enjoy seeing its history simulated, from spam filters to agents, with the jokes they recognise.

---

## 02. Design pillars

| Pillar | What it means | Systems |
|---|---|---|
| **Compute is a place** | Compute is not a number in a menu. You build it, power it, cool it and fix it, and its layout limits the largest run you can train. | datacenter · power · cooling · interconnect · failures |
| **You make the history** | The field moves forward over time, but your research can get there first. What you publish speeds up your rivals too. | research · publishing · field clock · secrets |
| **Every run is a bet** | A model is a planned, expensive training run with a live loss curve. A bad plan or a bad week in the datacenter can cost a year. | scaling laws · run events · evals · release |
| **Your product becomes your staff** | Late in the game your own models start to code, label, evaluate and do research. Automation is the reward, and it comes from the thing you built. | agents · digital workers · oversight |

---

## 03. Player arc

The stages are not scripted. They come from what you can afford and from which techniques the field, or you, have unlocked.

| Stage | Era (default) | Company | What you do | Systems that come into play |
|---|---|---|---|---|
| **Garage** | 2011–2013 | Founders in a rented room with a few GPUs | Take NLP contracts: spam filters, OCR, search ranking. Ship a small first model, such as a translation or speech product. | Building, contracts, first GPU rack, small training runs |
| **Research startup** | 2013–2017 | A team of researchers and engineers | Publish papers, raise a seed round, train neural translation and embedding models, build your first cluster room. | Research, publishing, hiring, funding, datacenter basics |
| **Lab** | 2017–2022 | Several teams, a real datacenter | Pretrain transformers, find the scaling curve, launch an API, decide whether to release weights. | Scaling laws, pretraining, data pipelines, API serving, open vs. closed |
| **Product company** | 2022–2024 | Hundreds of staff, millions of users | Launch a chat app, scale inference, handle incidents, sign cloud deals. | Post-training, red-teaming, trust, cloud deals, train-vs-serve split |
| **Frontier lab** | 2024–2027 | Campus plus several datacenters | Ship reasoning models and agents, design your own chips, buy power plants. | Reasoning compute, agents, chips, power contracts, regulation |
| **Beyond** | 2027+ | Whatever you built | Fictional future tech. Your models are a large part of your workforce. | Digital workers, automated research, endgame tracks |

---

## 04. Core loops

There are three nested loops. The **daily loop** is fixing the building: complaints, failed nodes, overheating rooms. The **model loop** runs over several in-game months: plan, gather data, pretrain, post-train, evaluate, release, serve. The **lab loop** runs over years: research, funding rounds, new eras, new chips.

```mermaid
flowchart LR
    clock["The field clock<br/>techniques go public · rivals train · chips get faster"]
    build["Build<br/><small>office · datacenter · power · cooling</small>"]
    hire["Hire and research<br/><small>skills · traits · papers · secrets</small>"]
    train["Train<br/><small>data · pretraining · post-training · evals</small>"]
    ship["Ship and serve<br/><small>API · apps · price · capacity</small>"]
    earn["Earn and raise<br/><small>revenue · funding · reputation · trust</small>"]
    clock -.-> hire
    build --> hire --> train --> ship --> earn
    earn -- "reinvest: more compute, more people, bigger runs" --> build
    ship -. "every GPU serving users is not training the next model" .-> train
```

The dotted line between serving and training is the game's central tension. Compute is shared. A hit product takes over the cluster you need for the next model.

---

## 05. Setup, time and goals

### New game

- **Start year.** 2011 by default (the deep-learning garage). 1990 starts in statistical NLP and is the full-history mode. 2017 starts on the day the transformer is published, for players who want to get straight to scaling.
- **History mode.** *Historical*: every technique goes public by its real year at the latest, whatever happens, and research only gets you there first. *Divergent*: the field moves only as fast as the labs push it, so a run can end up far from real history.
- **Difficulty.** A set of sliders, not presets only: starting cash, compute prices, rival aggressiveness, incident rate, regulation strictness.
- **Founders.** One to three founders, each with two traits and skill sliders. A founder can be a researcher, an engineer or a business lead, which changes the early game.
- **Identity.** Company name, logo editor and a name scheme for your models.

### Time

The simulation runs in real time with pause and speed controls. Staff commute, work, eat and go home. Monthly costs (salaries, rent, power, cloud bills) create steady pressure on cash.

LLM history speeds up, so game time slows down as it goes:

| Period | One in-game day equals | Reason |
|---|---|---|
| 1990–2011 | 1 quarter | A prologue. Progress is slow and the stakes are small. |
| 2012–2019 | 2 months | The neural and early-transformer years |
| 2020 onward | 1 month | Most of the history that matters happens here |

The player can stretch any period further (up to 4 days per month) for a slower game.

### Goals

The main mode is an open sandbox. Short-term direction comes from:

- **Tasks and rewards**, for example "train a model that passes the first coding benchmark".
- **Yearly awards** in four categories: Best Paper, Model of the Year, Product of the Year, Most Trusted Lab.
- **Optional victory tracks** you can switch on: *Market* (hold the largest share of model revenue for five years), *Research* (finish the speculative research tree), *Trust* (reach the top trust tier while staying a frontier lab).
- **Scenarios** with fixed starts and goals: "Garage 2011", "Catch up after the chat boom", "Open-weights insurgent", "Compute crunch 2023", "Regulated future".

---

## 06. Building the lab and the datacenter

Construction is free-form, in the Prison Architect style, on a large plot. There are four build modes: **Construct** (rooms, walls, doors, windows), **Furnish** (desks, whiteboards, coffee machines), **Datacenter** (racks, power, cooling, network cabling) and **Grounds** (roads, parking, substations, cooling towers).

### The office

The office works the way it does in Software Inc. Every room has environment values that change how well people work:

| Factor | How it works |
|---|---|
| Light | Windows and lamps. Dark rooms hurt mood. |
| Temperature | Heating and cooling for people. Office server closets add heat. |
| Noise | People, meetings and machines hurt focus. Researchers suffer more from noise than most roles. |
| Environment | Plants, furniture quality, whiteboards. Whiteboards give a small research bonus to the room. |
| Food and coffee | Break rooms early, then a kitchen with cooks. A good kitchen helps hiring. |
| Security | Badge doors, cameras, guards. Matters because model weights can be stolen (section 15). |

### The datacenter

The datacenter is the new half of the building game. It is where Software Inc.'s temperature system and server racks turn into the main puzzle.

| Factor | How it works |
|---|---|
| **Racks and nodes** | Each rack holds nodes of one chip generation. Racks only count toward a training run if they are linked in one cluster. |
| **Interconnect** | Racks are linked with network cabling in tiers (basic, fast, high-bandwidth fabric). The interconnect tier caps how many racks one run can use efficiently. A run spread over a slow network loses a lot of its speed. |
| **Power** | Every chip draws watts. The site has a grid connection with a hard cap. Raising it means substations, then long-term power contracts, then your own power plant. Running out of power throttles everything. |
| **Cooling** | Chips turn power into heat. Air cooling works early, but dense racks need liquid cooling, then cooling towers. Hot racks fail more often and run slower. |
| **Failures** | Nodes fail. The bigger the run, the more often something breaks. SRE staff repair failures. Their response time decides how much training time you lose. |
| **Security** | Racks hold your weights. Cameras, badge doors and an isolated network lower the theft risk. |

You can also **rent compute** from cloud providers instead of building it. Renting is fast and flexible but costs more, and it limits the size of your largest run (section 13).

> **Design read:** The office decides how well people work. The datacenter decides how big you can train. A player who only builds a pretty office will hit a ceiling on model size, and a player who only builds racks will lose staff. Both halves have to be built.

---

## 07. Employees

### Roles and skills

Every hire has a main **role** and several **specialization** skills.

| Role | Main job |
|---|---|
| **Researcher** | Runs research projects that produce techniques. Plans model specs. |
| **ML Engineer** | Builds training and evaluation code, runs training runs, does post-training. |
| **Infra Engineer** | Builds and runs the cluster and the inference stack. Raises training efficiency. |
| **Data Specialist** | Collects, cleans, licenses and generates data. Runs labeling operations. |
| **Product** | Designs apps and APIs, sets features, works with customers. |
| **Policy and Safety** | Red-teaming, safety research, regulator relations, responsible release. |
| **Go-to-market** | Sales, marketing, developer relations, enterprise deals. |

**Specializations:** Pretraining, Post-training (RL), Evals, Interpretability, Multimodal, Inference, Data, Systems. A project needs the matching specializations. A reasoning model needs strong Post-training, and a large run needs Systems and Inference people as well as researchers.

People improve through experience, conferences (a paid training course), reading groups (mentoring) and working next to stronger colleagues.

### Personality

Each person has exactly two traits. Pairs of traits get along well or badly, and compatibility shows up when you hire. The trait names are jokes about the field.

- **Positive:** Pager Hero (fixes failures at night with no mood penalty), Rubber Duck (raises teammates' effectiveness), First Principles (bigger research breakthroughs), Clean Code (fewer run bugs), Polyglot (works well across two specializations), Low Ego (gets along with everyone), Ten-X (fast, but expects a high salary)
- **Negative:** Nerd-Sniped (drifts onto interesting side problems), Loose Lips (leaks secrets when they leave or post online), Benchmark Gamer (scores look better than real ability), GPU Hoarder (holds back compute for their own experiments), Bikeshedder (slows design reviews), Yak Shaver (rebuilds the tools before using them), Meeting Magnet
- **Neutral:** Doomer (safety work goes faster, aggressive release plans upset them), Scaling-Pilled (pushes bigger runs, raises risk), Paper Mill (publishes a lot, which brings reputation but leaks secrets), Ex-Big Tech (good at process, expensive), Grad-Student Hours (works nights, hates morning meetings), Founder Mode (high output, low patience), Poster (raises hype online, but also leak risk)

People also form friendships, so poaching one person can unsettle a team.

### Needs, mood and effectiveness

Staff need food, coffee, toilets, quiet, light, a comfortable temperature, social time and, specific to this game, **compute access**. Researchers whose experiments sit in a queue for weeks lose mood quickly. Effectiveness depends on environment, traits, leadership, team fit, compute access and basic needs.

- **Compensation.** Salary plus equity. Equity is cheap early but dilutes founders. Researcher salaries rise sharply in the chat era as labs compete for talent.
- **Hiring.** Your reputation (papers, model quality, mission) sets how attractive you are. Top researchers care about compute per head as well as pay.
- **Poaching.** Rivals make offers to your best people. Counter-offers, equity refreshes and a good place to work reduce the risk.

---

## 08. Teams, leaders and staff

### Teams

Work goes to teams, not individuals. A team has a leader and is assigned to research projects, training runs, products or operations. Several teams can share a training run, with diminishing returns past about 12 people each.

Recommended team makeup grows with the era because runs get bigger:

| Project | 2012–16 | 2017–21 | 2022–24 | 2025+ |
|---|---|---|---|---|
| Frontier pretraining run | 2-2-1-0 | 4-6-3-2 | 6-12-8-4 | 8-16-12-6 |
| Post-training and RL | n/a | 1-2-0-1 | 3-5-1-3 | 4-8-2-4 |
| Small or distilled model | 1-1-0-0 | 2-3-1-1 | 2-4-1-1 | 2-4-1-1 |
| Chat or agent product | n/a | n/a | 1-3-2-0 + 3 product | 1-4-3-0 + 4 product |
| Evals and red-team | n/a | 0-1-0-1 | 1-2-0-3 | 2-3-0-5 |

*Researchers–ML engineers–infra engineers–data/safety. Proposed starting values.*

A tip for the in-game help, in the spirit of Software Inc.'s artists: infra engineers are the hardest to hire and the most often missing. A run without enough of them loses far more time to failures.

### Leaders

Leads with leadership skill run a team. Leads trained in people management can hire to targets, handle pay and complaints, and send people to conferences. **Research directors** set a team's research agenda and pick which projects to start. A weak director makes poor bets, the same way Software Inc.'s project-management mistakes work.

### Service staff

| Staff | Job | Temporary | Permanent / month |
|---|---|---|---|
| Cleaner | Keeps rooms clean | $50/hour | $1,000 |
| Facilities | Repairs furniture, lights and office HVAC | $100/hour | $1,800 |
| SRE (on-call) | Repairs failed nodes and cooling in the datacenter | $150 + $200/repair | $4,000 |
| Labeler (contract) | Produces labeled and preference data | $30/hour | n/a (contract only) |
| Security guard | Watches cameras, checks badges | n/a | $2,500 |
| Recruiter | Brings more and better applicants | n/a | $3,500 |
| Lawyer | Licensing deals, lawsuits, regulation filings | $400/hour | $8,000 |
| Comms | Handles press during launches and incidents | n/a | $4,000 |
| Receptionist | Needed to receive deals and visiting investors | n/a | $2,500 |

*Proposed 2011 prices. Salaries rise with the era.*

---

## 09. Making models

### What you build

The main product is a **model**. Models are built into **products** (section 12). Model types unlock over the history:

| Model type | Unlocks | Notes |
|---|---|---|
| **Classic NLP system** | 1990 | Spam filter, spell checker, OCR, search ranker. Statistical, cheap, contract-friendly. |
| **Translation model** | 1990 (statistical), 2014 (neural) | The first big neural win. Good revenue in the 2010s. |
| **Speech model** | 2011 | Dictation and voice assistants |
| **Embedding model** | 2013 | Search, recommendation, later retrieval for chat products |
| **Base language model** | 2018 | Pretrained on text. Weak on its own, the foundation for everything after. |
| **Chat model** | 2022 | A base model plus instruction tuning and preference training |
| **Code model** | 2021 | Trained or tuned on code. Powers coding assistants. |
| **Multimodal model** | 2021 (images in), 2024 (audio and images out) | Adds vision and audio features to a model |
| **Reasoning model** | 2024 | Trained with RL to think before answering. Costs much more compute per answer. |
| **Agent model** | 2024 | Tool use, computer use and long tasks |

### Capabilities

Each model has **capabilities**, which play the role of Software Inc.'s features. Capabilities appear when three conditions are met: the right **techniques** are known (section 11), the right **data** is in the mix (section 10), and the model is good enough, meaning its **loss** is below a threshold.

| Capability | Needs |
|---|---|
| Fluent text | Base model below loss threshold 1 |
| Instruction following | Instruction tuning technique + instruction data |
| Chat | Preference training (RLHF) + preference data |
| Code | Code in the data mix + loss threshold 2 |
| Tool use | Function-calling technique + tool-use data |
| Long context | Efficient attention technique + long documents in the data mix |
| Vision | Multimodal technique + image data |
| Step-by-step reasoning | Reasoning-RL technique + verifiable problems data + loss threshold 3 |
| Computer use | Agent technique + vision + reasoning |
| Autonomous research | Speculative tech (section 16) |

Each capability appeals to three submarkets in different amounts: **Consumers**, **Developers** and **Enterprise**.

### Models depend on each other

As in Software Inc., products are linked. A chat model is built on a base model. A small cheap model is distilled from a big one. Products are built on models, and every product needs serving capacity in your datacenter or a rented cloud.

```mermaid
flowchart LR
    chips["Chips<br/><small>bought, rented or designed</small>"]
    dc["Datacenter<br/><small>power · cooling · interconnect</small>"]
    data["Data<br/><small>web · code · books · licensed · synthetic</small>"]
    tools["Tooling<br/><small>training framework · tokenizer · evals · inference engine</small>"]
    base["Base model"]
    tuned["Tuned models<br/><small>chat · code · reasoning · agent</small>"]
    small["Distilled models<br/><small>cheap and fast</small>"]
    prod["Products<br/><small>API · chat app · coding tool · enterprise · agents</small>"]
    chips --> dc --> base
    data --> base
    tools --> base
    base --> tuned --> prod
    tuned -- "distillation" --> small --> prod
    dc -. "serving capacity" .-> prod
```

Owning the whole chain (your own chips, your own data, your own tooling) cuts costs and keeps rivals out. Each link can also be sold: model weights can be licensed, the API can be resold by partners, and in the late game you can rent out your datacenter.

### Scaling laws: the hidden formula

Model quality comes from one formula, the Chinchilla form of the scaling law:

```text
Loss(N, D) = E + A / N^α + B / D^β
  N = parameters, D = training tokens
  starting constants: E 1.69 · A 406.4 · B 410.7 · α 0.34 · β 0.28
Training compute ≈ 6 · N · D   (FLOPs)
Compute-optimal: about 20 tokens per parameter
Effective N and D are multiplied by technique bonuses and data quality
```

Research changes the formula and what you can see of it:

- **Techniques** shift the curve. A better architecture or optimizer is a multiplier on effective compute. Mixture of experts raises effective N without raising compute per token as much.
- **Data quality** multiplies effective D. Junk data counts for less.
- **Knowledge changes the interface.** Before your lab discovers scaling laws, the run planner only shows a vague estimate ("this might be better than last time"). After the discovery, it draws the actual loss curve and the predicted capabilities. After compute-optimal scaling, it suggests the best balance of N and D for your budget. A lab that skips this research is effectively planning blind.

### Development phases

| Phase | What happens |
|---|---|
| **Proposal** | Write the model spec: type, architecture, parameters, token budget, context length, data mix, capabilities to target and compute reserved. Researchers turn it into a plan. Overplanning wastes time. |
| **Data prep** | Data teams gather and clean the data mix. Not enough clean data stalls the run or lowers effective D. |
| **Pretraining** | The training run. A live loss curve drops over weeks or months. Run events happen (below). You can stop early, extend or roll back. |
| **Post-training** | Instruction tuning, preference training and reasoning RL. Cheaper than pretraining, but it decides how the model feels to users. |
| **Evals and red-team** | Benchmarks set its position on leaderboards. Red-teaming finds dangerous or embarrassing behaviour before users do. Skipping this phase is fast but risky. |
| **Release** | Choose the release type: API only, app, open weights, or staged. Set the price. Launch event and press. |
| **Serving and updates** | Serve users from your capacity. Fix problems, release updated versions, distill smaller models, and eventually retire it. |

### Run events

A training run is the riskiest part of the game. Events during pretraining:

| Event | Effect | What helps |
|---|---|---|
| Node failure | Run pauses until repaired | SRE staff, spare nodes, Pager Hero trait |
| Loss spike | The curve jumps up. Roll back to the last checkpoint and lose the time since. | More frequent checkpoints (cost storage and some speed), stability techniques |
| Data bug | Part of the data was broken. Effective D drops. | Data specialists, Clean Code trait |
| Overheating | Racks throttle and fail more | Better cooling |
| Power cap | Run slows to fit the power budget | Grid upgrades, power contracts |
| Eval surprise | A capability appears early, good or bad | Interpretability research shows these in advance |

### The data model underneath

All content lives in plain-text data files, the main lesson from Software Inc. A simplified view:

```text
Technique
  Field          Architecture | Optimization | Data | PostTraining | Inference | Safety | Systems
  FieldYear      year it goes public at the latest in Historical mode
  ResearchCost, Prerequisites, Specialization
  Effect         compute multiplier, unlocks capability or model type, changes the formula
  Publishable    true | false

ModelSpec
  Type, Architecture, Params, Tokens, ContextLength
  DataMix        source → share
  PostTraining   list of techniques
  ReservedCompute

Capability
  LossThreshold, RequiredTechniques, RequiredData
  Submarkets     three weights (consumers, developers, enterprise)
  Benchmark      the eval that measures it, and the year it saturates

DataSource
  Tokens, Quality, CostPerToken, LegalRisk, Freshness, Unlock

Chip
  Year, FLOPs, Memory, Watts, Price, Interconnect
```

---

## 10. Data

Data is the second resource after compute.

| Source | Tokens | Quality | Cost | Risk |
|---|---|---|---|---|
| Public web crawl | Very large | Low to medium | Cheap | Copyright lawsuits, junk |
| Code repositories | Medium | High for code | Cheap | License disputes |
| Books and papers | Medium | High | Licensing deals | Lawsuits if not licensed |
| Licensed media and forums | Medium | Medium to high | Expensive, ongoing | Deals can end |
| Human-labeled data | Small | Very high | Very expensive | Labeler working conditions in the press |
| Preference data | Small | Needed for chat | Expensive | Same as above |
| Synthetic data (from your models) | Unlimited | Depends on your best model | Compute cost | Quality collapse if overused |
| User data (from your products) | Grows with users | Medium | Free | Privacy incidents, trust loss |

### The data wall

In the mid-2020s, high-quality human text runs low for everyone. Effective D stops growing unless you find new sources. Players get through it with licensing deals, synthetic data, reasoning RL on verifiable problems, or multimodal data. This is meant as a mid-game crisis that changes strategy.

### Filtering

Data specialists can spend time on **filtering**, which lowers the token count but raises quality. Filtering research (deduplication, quality classifiers) raises how much quality you get per hour.

---

## 11. Research and publishing

### Research projects

Researchers work on projects drawn from the **technique tree** (see the appendix for the full field clock). A project has a cost in researcher time and compute, a chance of success that depends on skill, and sometimes a surprise result. Compute for experiments comes out of the same cluster as everything else.

### The field clock

Every technique has a **field year**. In Historical mode the technique goes public for everyone by that year at the latest. If your lab finds it earlier, you get a lead, which is the gap between your discovery and the field year. Rivals can also find techniques early.

### Publish or keep it secret

When you discover a technique you choose:

| Choice | You get | You lose |
|---|---|---|
| **Publish** | Reputation, hiring appeal, a Best Paper award chance, happier researchers (especially Paper Mill) | The technique goes public now. Every rival gets it. |
| **Keep secret** | Your lead lasts until the field year or until it leaks | Researchers grow unhappy over time, and secrets leak when people leave (Loose Lips doubles the risk) |
| **Patent** (late game) | Licence income, a legal weapon | Lawyer costs, a reputation hit with the research community |

### Open weights

Releasing a model's weights is a separate choice at release time. It brings **developer mindshare**, an ecosystem of fine-tunes that raises your brand and recruiting, and goodwill with the open community. It gives up direct revenue from that model, and rivals can distill from it. An "open-weights insurgent" strategy should be viable: low revenue, high mindshare, funding from investors who back the open approach.

---

## 12. Products, pricing and serving

### Products

| Product | Unlocks | Revenue | Notes |
|---|---|---|---|
| Contracts | Start | Fixed fee | Early cash: spam filters, OCR, ranking, translation for clients |
| Licensed system | 1990 | Licence fee | Sell a model to a company to run themselves |
| API | 2020 | Price per token | Developers build on it. Mindshare and usage grow together. |
| Chat app | 2022 | Subscriptions + free tier | Consumers. Huge usage, huge serving cost. |
| Coding assistant | 2021 | Subscriptions per seat | Developers. A good early product for a code model. |
| Enterprise platform | 2023 | Contracts | Slow sales, steady money, needs trust and compliance |
| Agents | 2025 | Per task or per seat | Needs agent capability. High value, high incident risk. |
| Compute rental | Late game | Per hour | Rent out spare datacenter capacity |

### Pricing and deflation

Prices per token fall every year as chips get faster and techniques get more efficient. Rivals and open-weights models push prices down further. A product that was profitable at launch can lose money a year later unless you distill a cheaper model or improve your inference efficiency. This keeps the late game from settling into a fixed money machine.

### Serving

Every product draws **serving capacity**, measured in tokens per second, from your cluster or from rented cloud.

- **Too little capacity** means rate limits, slow responses and outages. Users leave and trust drops.
- **Too much capacity** means idle GPUs that could be training.
- **Reasoning and agent products** use far more compute per request, so serving costs jump in the late game.
- **Inference techniques** (quantization, batching, speculative decoding, distillation) raise tokens per GPU.

### The train-vs-serve split

A slider on each cluster sets how much goes to training and how much to serving. Moving it is the game's most frequent big decision. A launch that goes viral can force you to pause your next training run, which is how a hit product can leave you behind on the next model.

### Marketing and launches

Go-to-market staff build **hype** before a launch and **mindshare** after it. A launch event (keynote, blog post, benchmark chart) gives a short spike. Leaderboard rank matters to developers, but Benchmark Gamer employees can inflate scores, and an exposed inflation costs trust.

---

## 13. Compute and chips

### Chip generations

Chips arrive in fictional generations, about every two years, each roughly 2.5 times faster than the last for a similar power draw. Older chips stay usable but cost more in power per FLOP.

| Generation | Year | Notes |
|---|---|---|
| Gaming GPU | 2011 | Cheap, low memory, consumer cooling |
| Data GPU 1 | 2014 | First chips made for training |
| Data GPU 2 | 2016 | Fast interconnect between chips |
| Tensor core GPU | 2018 | Big jump for training |
| Gen 5 | 2020 | Needs liquid cooling at full density |
| Gen 6 | 2022 | The chip everyone wants during the chat boom |
| Gen 7 | 2024 | Rack-scale systems, very high power per rack |
| Custom accelerator | 2023+ | Your own design (late game) |

*Fictional chip names in the game. Years follow the real pace of datacenter accelerators.*

### Supply

Chips come from a market with limited supply. During booms (2017 in a small way, 2023 in a big way) there are **allocation queues**. Big orders, long-term contracts and a good relationship with the chip maker get you served first. Rivals can lock up supply.

### Cloud deals

Cloud providers offer compute credits in exchange for equity or exclusivity. A cloud deal can carry a lab through the expensive middle game, but it limits where you can serve and who you can partner with.

### Your own chips

From 2023 a chip design team (Systems specialists) can design a custom accelerator in a design editor: pick compute units, memory and interconnect, then contract a fab. It takes years and costs a lot. The reward is cheaper training and serving, and independence from the chip market. This is the late-game manufacturing track, like hardware in Software Inc.

### Power

From the mid-2020s power, not chips, becomes the limit. Grid upgrades take months, power contracts take years, and your own plant takes even longer. This turns the late-game datacenter into a long-term planning puzzle.

---

## 14. Market and finance

### Competitors

Rivals are fictional labs drawn from archetypes, spawned over time and randomized each run.

| Archetype | Behaviour |
|---|---|
| **Big-tech incumbent** | Huge compute and data, slow to ship, enters the market late but hard |
| **Research purist** | Publishes everything, wins awards, weak at products |
| **Product shop** | Ships fast on rented compute, often on others' models |
| **Open-weights collective** | Releases strong free models, pushes prices down |
| **Fast follower** | Distills from leaders, sells cheap |
| **Chip giant** | Sells chips to everyone, sometimes trains models itself |
| **National lab** | Appears in the regulation era, funded by governments |

Rivals train runs, publish, poach, get funded, go bankrupt and get bought.

### Ways to make money

| Source | How it works |
|---|---|
| Contracts | Early cash, with quality and deadline requirements |
| Products | API, apps, assistants, enterprise, agents (section 12) |
| Licensing | Model weights and techniques licensed to other companies |
| Partnerships | Others build products on your models for a revenue share |
| Compute rental | Spare datacenter capacity |
| Investments | Shares in other labs and startups |

### Funding

Funding replaces Software Inc.'s bank loans as the main source of early cash. LLM labs burn far more money than they make for years.

- **Rounds.** Seed, Series A to D, then mega-rounds. Your valuation depends on hype, leaderboard position, revenue growth and talent.
- **Dilution.** Each round gives away equity. Founders below a stake threshold lose board control, and the board can force strategy (ship faster, cut safety, sell the company).
- **Investor milestones.** Some rounds come with targets ("ship a chat product by Q3"), like publisher deadlines in Software Inc.
- **Strategic investors.** Cloud providers and chip makers invest with compute instead of cash.
- **IPO.** Possible in the late game. Brings public shares, quarterly pressure and takeover risk.

### Takeovers and acqui-hires

You can buy small startups for their people and techniques. You can buy shares in rivals, and holding more than half allows a takeover. Bought labs become subsidiaries that can focus on one model type or product.

### Money management

Rent, power, cloud bills, salaries and serving costs are monthly. Taxes are yearly. Lawsuits (copyright, privacy) and regulatory fines are events. Use 64-bit money from day one: late-game AI fortunes and compute bills are very large.

---

## 15. Safety, trust and regulation

This section is a mechanic, not a message. The game takes no side on AI policy. It models the pressures labs faced.

### Trust

Your lab has a **public trust** meter and a **regulator attention** meter.

- **Incidents** happen at a rate that rises with capability and user count, and falls with safety investment. Examples: a jailbreak goes viral, a model gives harmful advice, a hallucination ends up in the news, a privacy leak, an agent does something its user did not want.
- **Incidents cost trust.** Low trust loses enterprise customers, makes regulators look harder and hurts hiring for safety-minded people (Doomer trait).
- **Red-teaming** before release catches part of the incidents. **Interpretability** research lowers the rate over time and warns you about surprising capabilities.

### Release policy

You can write a **release policy**: a standing rule such as "no release without red-team sign-off" or "pause scaling if eval X passes without safeguards". Policies are a form of delegation. They slow you down but raise trust and lower incident rates. Breaking your own policy costs more trust than not having one.

### Regulation

From the mid-2020s, regulation events can arrive: reporting rules for large runs, licensing requirements, data rules, export controls on chips. How strict they get depends on the difficulty setting and on the total number of incidents across the whole industry, so a reckless rival can bring rules down on everyone.

### Weight theft

Model weights are valuable. Burglars from Software Inc. become **intruders** who target your datacenter, and insiders can leak weights. Stolen weights show up as a rival's model. Security staff, badge doors, an isolated network and background checks lower the risk.

---

## 16. Delegation and automation

Delegation keeps a large lab manageable, as in Software Inc.

- **HR.** Trained leads hire to role targets, handle pay and complaints, send people to conferences.
- **Research directors.** Set agendas and start research projects on their own.
- **Run policies.** Default checkpoint frequency, automatic retry after failures, automatic rollback on spikes.
- **Capacity policies.** Rules for the train-vs-serve split, such as "keep serving latency under X, give the rest to training".
- **Release policies.** See section 15.

### Models as employees

The automation reward is the game's signature idea. Once one of your models has the right capability, you can deploy **digital workers**: instances of your model that take on work.

| Capability | Digital worker | Takes over |
|---|---|---|
| Code | Coding assistant | Speeds up ML and infra engineers |
| Agent | Coding agent | Does engineering tasks on its own |
| Agent + vision | Ops agent | Handles routine datacenter tickets |
| Reasoning | Eval and red-team agent | Runs evals and finds failures |
| Synthetic data | Data generator | Produces training data |
| Autonomous research (speculative) | Research agent | Runs research projects |

Digital workers do not need desks or coffee. They need **serving capacity**, so every digital worker competes with your customers and your training runs for the same GPUs. They have their own weaknesses, taken from the model: hallucination rate, how often they need human review, and incidents when they act without **oversight**. Human reviewers (Policy and Safety staff) keep that risk down.

> **Design read:** Software Inc. turns the player from a doer into a CEO. Scaling Law goes one step further: the player becomes the CEO of a lab whose staff is partly made of its own product. The late game becomes a question of how much to trust what you built.

### Endgame

After the present day the technique tree continues into **speculative tech**: automated research, long-horizon agents, new architectures, very large power projects. Automated research speeds up the whole tree, which lets a run end in a fast takeoff if you push it. Whether that ends in a win depends on the victory track and on trust and oversight (section 05). The exact endgame theme is still an open question (section 19).

---

## 17. Multiplayer and modding

### Multiplayer

Up to four labs on one map, in a shared market and a shared field clock. Competitive play has poaching, publishing races and supply fights over chips. Co-op play lets labs share a datacenter, license each other's models and split research. A shared regulation meter means one reckless player affects all of them.

### Modding

- **Data mods** for techniques, model types, capabilities, data sources, chips, rival archetypes, traits and name generators.
- **Scenarios** with start conditions, scripted events and goals.
- **Scripted events** through a small scripting language, with hooks for run start, run end, release, incident and month end.
- **Furniture and rack models** through an in-game editor.
- **Workshop** for mods and building blueprints (including datacenter layouts).

---

## 18. What makes it fun

### Two building games that pay into each other

The office decides how well people work and the datacenter decides how big you can train. Both are creative and both change the numbers.

*Mechanic:* environment stats, power, cooling, interconnect · *Feeling:* creative ownership, engineering pride

### Watching the loss curve

The live loss curve during a big run is the game's main source of tension. Months of money ride on a line on a chart, and a spike at 3 a.m. is a small drama.

*Mechanic:* run events, checkpoints, rollbacks · *Feeling:* suspense, relief

### Getting there first

Discovering a technique years before the field, and deciding whether to publish it, makes the player part of the history and not only a witness to it.

*Mechanic:* research, field clock, publish or secret · *Feeling:* foresight, cleverness

### Seeing more of the map

Research reveals the scaling curve in the interface. Going from guessing to planning with real predictions feels like real progress.

*Mechanic:* knowledge-gated UI · *Feeling:* mastery, understanding

### The train-vs-serve dilemma

Success creates its own problem. A viral product takes over the compute you need to stay ahead, so there is always a hard choice.

*Mechanic:* shared compute, deflation · *Feeling:* steady tension, meaningful choices

### People with personalities

Joke traits about the field turn staff into characters. A GPU Hoarder with Pager Hero is both a problem and a hero.

*Mechanic:* traits, compatibility, friendships, poaching · *Feeling:* attachment, emergent stories

### Your models join the team

Watching your own product take over work, and deciding how far to trust it, gives the late game a theme that no other tycoon has.

*Mechanic:* digital workers, oversight, automated research · *Feeling:* awe, unease, mastery

### A different history every run

Rivals, chip supply, incidents and the divergent mode make each run play out differently.

*Mechanic:* randomized rivals, field clock modes · *Feeling:* discovery, replay

---

## 19. Risks and open questions

- **Too technical.** Loss curves, tokens and interconnects could lose players who don't follow AI. The game has to teach through the interface (plain names, tooltips, a first scenario that explains one idea at a time), and the joke traits keep the tone light.
- **A short history.** The real core of the story is under ten years. The prologue eras, the slower game clock and the speculative future have to carry enough of the playtime. Playtest whether the 2011–2017 stretch is fun on its own.
- **Real names.** Use fictional labs, chips and models throughout. The real history works as the field clock and as references in jokes. This avoids legal risk and keeps the game its own thing.
- **Sensitive topics.** AI safety, copyright and labor are live arguments. The game should model them as pressures with costs on both sides and avoid taking a political position.
- **The history keeps moving.** Because the field clock is data, updates can add new years. Plan a yearly "history update" from the start.
- **Endgame theme.** Undecided: a race to automated research, a trust-and-oversight track, or both. This choice sets the tone of the whole game and should be decided before the speculative tree is written.
- **Snowballing.** Software Inc.'s economy snowballs late. Here, price deflation, rising salaries, power limits and regulation are meant to counter that. Needs balance testing.
- **Performance.** Datacenters with thousands of racks and a market of many rivals can slow late games. Simulate racks in groups and plan for scale early, which is one of Software Inc.'s stated lessons.

---

## 20. Scope and milestones

| Milestone | Contents | Question it answers |
|---|---|---|
| **Prototype** | Spreadsheet or console sim of the scaling formula, training runs, train-vs-serve split and one rival | Is planning and running a training run fun on its own? |
| **Vertical slice** | 2017–2023 only. One office, one datacenter room, base and chat models, API and chat app, 3 rivals, 20 techniques. | Do the building and market halves feed each other? |
| **Alpha** | 2011–2027. Full technique tree for the real history, data system, funding, trust and incidents, digital workers | Does the whole arc hold up across a long save? |
| **Beta** | 1990 prologue, speculative era, chips, power, regulation, scenarios, modding | Is there enough game after the present day? |
| **1.0** | Balance, tutorials, localization, multiplayer | |

---

## 21. Appendix: the field clock

The techniques that drive the game, with the real-world anchors their field years come from. In the game, techniques have plain names, and labs and products are fictional.

| Field year | In-game technique | Unlocks | Real-world anchor |
|---|---|---|---|
| 1990 | Statistical language models | Classic NLP systems, statistical translation | n-gram models; IBM statistical translation models (around 1990) |
| 1997 | Long short-term memory | Better sequence models (weak until GPUs) | LSTM paper, 1997 |
| 2003 | Neural language models | Research only, too slow to train | Neural probabilistic language model, 2003 |
| 2007 | GPU computing | GPU racks become useful for training | General-purpose GPU programming platforms, 2007 |
| 2012 | Deep networks on GPUs | Neural models beat statistical ones | ImageNet image-classification breakthrough, 2012 |
| 2013 | Word embeddings | Embedding models, better search | word2vec, 2013 |
| 2014 | Sequence to sequence + attention | Neural translation | seq2seq and attention papers, 2014 |
| 2016 | Production neural translation | Translation products at scale | Neural machine translation deployed at scale, 2016 |
| 2017 | Transformer | Fast parallel training. Base models become possible. | "Attention Is All You Need", 2017 |
| 2017 | Learning from human preferences | Research base for RLHF | Deep RL from human preferences, 2017 |
| 2017 | Mixture of experts | Effective N grows faster than compute | Sparsely-gated mixture of experts, 2017 |
| 2018 | Generative pretraining | Base language models | First generative pretrained transformer and BERT, 2018 |
| 2019 | Staged release | Release option: staged | Staged release of a 1.5B-parameter model, 2019 |
| 2020 | Scaling laws | The run planner shows the loss curve | Scaling-laws paper, January 2020 |
| 2020 | Few-shot prompting at scale | API product | 175B-parameter model, 2020 |
| 2020 | Retrieval augmentation | Embedding plus retrieval in products | RAG paper, 2020 |
| 2021 | Code models | Code model, coding assistant | Code-trained models and the first coding assistant, 2021 |
| 2021 | Low-rank fine-tuning | Cheap fine-tunes, open-weights ecosystem grows | LoRA, 2021 |
| 2021 | Image-text models | Multimodal input | Contrastive image-text models, 2021 |
| 2022 | Chain-of-thought prompting | Small reasoning bonus | Chain-of-thought paper, 2022 |
| 2022 | Compute-optimal scaling | Planner suggests the best N and D | Chinchilla paper, 2022 |
| 2022 | Instruction tuning + RLHF | Instruction following, chat | Instruction-following models trained with human feedback, 2022 |
| 2022 | Efficient attention kernels | Long context gets cheaper | FlashAttention, 2022 |
| 2022 | Chat assistant | Chat app product, consumer market opens | First mass-market chat assistant, November 2022 |
| 2022 | AI feedback training | Cheaper preference data, safety bonus | Constitutional AI, December 2022 |
| 2023 | Open-weights base models | Open-weights rivals become strong | Open-weights model releases, 2023 |
| 2023 | Function calling | Tool use | Function-calling APIs, 2023 |
| 2023 | Direct preference optimization | Cheaper post-training | DPO, 2023 |
| 2024 | Million-token context | Long-context capability | Million-token context windows, early 2024 |
| 2024 | Native multimodal | Audio and image output | Natively multimodal assistants, 2024 |
| 2024 | Reasoning RL | Reasoning model type. Serving cost per request jumps. | Models trained to reason before answering, September 2024 |
| 2024 | Computer use | Agent model type | Computer-use agents, October 2024 |
| 2024 | Tool protocols | Agents connect to products more easily | Open protocols for connecting models to tools, November 2024 |
| 2025 | Cheap open reasoning | Prices drop, open-weights reasoning rivals | Low-cost open-weights reasoning model, January 2025 |
| 2025 | Coding agents | Coding agent digital worker | Agentic coding tools, 2025 |
| 2027+ | Speculative | Long-horizon agents, automated research, new architectures | Fictional |

---

## Sources and confidence

This is a design document, not a description of a game that exists. The structure is adapted from the reverse-engineered study of Software Inc. in [software-inc-gdd.md](software-inc-gdd.md), using genre ideas (free-form building, needs, a simulated market, data-driven content) and not that game's content, names or look.

- **Scaling formula.** The Chinchilla form and its fitted constants (E 1.69, A 406.4, B 410.7, α 0.34, β 0.28) and the rule of thumb of about 20 tokens per parameter come from Hoffmann et al., *Training Compute-Optimal Large Language Models* (2022). Training compute ≈ 6ND is the standard estimate from Kaplan et al., *Scaling Laws for Neural Language Models* (2020). In the game these are starting values for balancing.
- **Field clock.** The years in the appendix come from general knowledge of the published research and product history, not from a fresh source check. They should be verified before they are written into game data, especially the 2024–2025 entries.
- **Prices, salaries, team sizes, chip pacing and all other numbers** are proposals for balancing.
