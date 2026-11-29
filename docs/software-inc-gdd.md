# Software Inc. — Game Design Document (reverse-engineered)

A tycoon game about growing a software company from a one-room startup in 1980 into a tech conglomerate. You build the office, look after the people in it, ship products into a simulated market, and slowly hand the day-to-day work to your managers.

*Compiled 29 Nov 2026 · describes Beta 1.8.42 and the announced Overhaul update · sources and confidence notes at the end*

## Contents

1. [Overview](#01-overview)
2. [Design pillars](#02-design-pillars)
3. [Player arc](#03-player-arc)
4. [Core loops](#04-core-loops)
5. [Setup, time and goals](#05-setup-time-and-goals)
6. [Building the office](#06-building-the-office)
7. [Employees](#07-employees)
8. [Teams, leaders and staff](#08-teams-leaders-and-staff)
9. [Making products](#09-making-products)
10. [Marketing and distribution](#10-marketing-and-distribution)
11. [Hardware and manufacturing](#11-hardware-and-manufacturing)
12. [Market and finance](#12-market-and-finance)
13. [Delegation and automation](#13-delegation-and-automation)
14. [Multiplayer and modding](#14-multiplayer-and-modding)
15. [What makes it fun](#15-what-makes-it-fun)
16. [Weak spots](#16-weak-spots)
17. [Genre peers](#17-genre-peers)
18. [Development history](#18-development-history)
19. [Lessons for designers](#19-lessons-for-designers)
- [Sources and confidence](#sources-and-confidence)

---

## 01. Overview

Software Inc. combines three kinds of game. It is a free-form building game in the style of Prison Architect, a people simulation in the style of The Sims, and a market simulation of the software industry. The developer names Game Dev Tycoon, Prison Architect, The Sims and Theme Hospital as inspirations.

You start as a founder with a small budget. You rent or build a room, take small contract jobs and design your first product. Over decades of in-game time you hire teams, build a multi-storey office, release operating systems, engines, games and tools, run servers and print physical copies. Later you manufacture hardware, trade shares and take over competitors. AI companies compete for the same users the whole time, and the technology of each era decides which features you can build.

### Fact sheet

| | |
|---|---|
| **Developer / publisher** | Coredumping, a one-person studio (Denmark) |
| **On Steam** | Early Access since 1 May 2015 |
| **Current build** | Beta 1.8.42 (20 Aug 2026). A large "Overhaul" update is in final work. |
| **Engine** | Unity |
| **Platforms** | Windows, macOS, Linux |
| **Modes** | Single-player sandbox. Online and LAN multiplayer for up to 4. Campaign in development. |
| **Price** | €22.54 on Steam (EU store). From $16 on itch.io. |
| **Reception** | Very Positive: 94% of about 5,700 English Steam reviews |
| **Top Steam tags** | Management, Economy, Simulation, Capitalism, Building, Sandbox |

### High concept

Build the office, hire the people, ship the software, own the market. Every system feeds the next one. Comfortable offices make effective employees, effective employees make good products, good products bring the money for bigger offices.

### Audience

- Players of slow, deep management sims who enjoy many interlocking systems more than fast action. One Steam reviewer compared it to Football Manager in a genre full of FIFAs.
- Builders who like designing and tuning interior layouts.
- People who work in software or games and enjoy seeing their industry simulated, including its history from text terminals to VR.

---

## 02. Design pillars

The game does not publish formal pillars. These four are inferred from its systems and from how the developer describes it.

| Pillar | What it means | Systems |
|---|---|---|
| **A place people want to work** | The building is a mechanical system. Light, noise, temperature, air, food and furniture all change how well people work. | building · environment · needs |
| **Software that fits its era** | Products are built from features that unlock over real computing history. A good product is the right feature set for its year, platform and market. | design document · tech levels · submarkets |
| **Outgrow the micromanagement** | You start by doing everything yourself. As the company grows, team leaders, HR and project management take over the repetitive work, and you become the CEO. | leaders · HR · project management |
| **A living market** | A randomized market of AI companies releases products, licenses platforms, goes public and goes bankrupt. Every playthrough plays out differently. | AI companies · stocks · deals · takeovers |

---

## 03. Player arc

A full run moves through four rough stages. The stages are not scripted. They come from what you can afford and which systems you need as the company grows.

| Stage | Company | What you do | Systems that come into play |
|---|---|---|---|
| **Garage** | Founder alone in a small rented room | Take short contracts for quick cash. Ship a small first product such as a 2D editor or audio tool. | Build and furnish, contracts, design → alpha → beta → release |
| **Studio** | First team of hires | Add a break room, toilets and a lounge. Market and support products. Start your own OS or game engine. | Hiring, needs, personalities, marketing, support, physical printing |
| **Company** | Several teams with leaders | Hand off HR and project cycles. Run servers and an online store. Take deals through reception. | Leaders, HR, project management, hosting, distribution, deals, publishers |
| **Conglomerate** | Multi-storey campus, subsidiaries | Manufacture hardware, license platforms, trade shares, take over rivals, manage taxes. | Production lines, stocks, subsidiaries, accounting, awards |

---

## 04. Core loops

The game runs three nested loops. The **daily loop** is placing rooms and furniture and fixing complaints. The **product loop** is designing, building, releasing and supporting a product over several in-game months. The **company loop** runs over years, as new technology unlocks, markets shift and the company reinvests.

```mermaid
flowchart LR
    clock["The clock runs from 1980<br/>features unlock by year · rivals rise and fall"]
    build["Build the office<br/><small>rooms · furniture · light · heat · noise</small>"]
    hire["Hire and manage<br/><small>skills · traits · needs · teams</small>"]
    dev["Design and build<br/><small>features · phases · code · art · bugs</small>"]
    rel["Release and sell<br/><small>price · hype · print · servers</small>"]
    earn["Earn and grow<br/><small>sales · deals · shares · reputation</small>"]
    clock -.-> dev
    build --> hire --> dev --> rel --> earn
    earn -- "reinvest: bigger office, more teams, more automation" --> build
```

The product loop sits inside the company loop. The calendar keeps changing what "a good product" means, so the loop never settles into one answer.

---

## 05. Setup, time and goals

### New game

- **Difficulty.** Easy, Medium and Hard. Since Beta 1.7 each difficulty is a set of adjustable settings. Community guides recommend Easy without a loan for a first run, because the founder then draws no salary.
- **Start year.** 1980 by default. Starting earlier means smaller rival companies.
- **Days per month.** The game is balanced around one in-game day per month. You can lengthen months for a slower pace. A 2020 guide lists a maximum of 8.
- **Founder.** A custom avatar with two personality traits and starting skill sliders. You can split the company among several founders, and since 1.8.28 you can set the founder's age.
- **Identity.** A procedural company logo with a layered logo editor (Beta 1.6–1.7).

### Time

The simulation runs in real time with pause and speed controls. Employees commute in, work a day, eat, take breaks and go home. Weather such as rain and thunder exists. When the building is empty you can skip ahead to the next arrival. Monthly costs for salaries, rent, utilities and servers create steady cash-flow pressure.

### Goals

The main mode is an open sandbox with no win condition. Short-term direction comes from a task and reward system (added in Alpha 11.6), Steam achievements (Beta 1.7.32), yearly industry awards in four categories (Beta 1.6), and the market itself. A campaign mode is being built as part of the Overhaul update that leads toward 1.0.

---

## 06. Building the office

Construction is free-form, in the style of Prison Architect. You work on a large plot. One 2019 reviewer counted 73,984 buildable tiles. You draw walls into rooms, then furnish them. There are three build modes: **Construct** (rooms, windows, doors), **Furnish** (tables, computers, coffee machines) and **Roads** (roads, paths and parking).

- **Vertical.** Up to ten storeys plus a basement. The game has staircases with railings, atriums and balconies (Beta 1.3), elevator shafts (1.8.22) and slanted roofs (Alpha 10.8). The Overhaul update adds rooms inside rooms.
- **Commuting.** Roads, paths, bike racks and parking lots. Employees drive or ride in, and long commutes cause complaints.
- **Tools.** Copy and paste, blueprints you can share on the Steam Workshop, room styles, material and colour mapping (Beta 1.4), wall art from your own images, and fences.

### The building as a simulation

Every room has environment values that change how well people work. This is what turns decorating into gameplay.

| Factor | How it works |
|---|---|
| Light | A room is dark until it has windows or lamps. |
| Temperature | Radiators, ventilation and cooling. The system was overhauled in Alpha 10.3 and again in 11.4. |
| Noise | People and machines make noise, which hurts focus. Reworked in Alpha 9.4. |
| Environment | Plants, decor and furniture quality. Furniture projects an "aura" onto its room. |
| Air quality | Per-room gas and dust clouds that doors and garage ports push outside. Replaced the older odour mechanic in the 2026 "garbage update". |
| Dirt and trash | Shoes track in dirt, employees create paper trash, and cooks and eaters spill food. Cleaners and trash cans deal with it. |
| Wear | Furniture and lights break and need maintenance staff. Computers run slower and break down unless IT looks after them. |
| Security | Burglars can break in. Police get called, and cameras need a surveillance desk with a guard (Beta 1.3). |

> **Design read:** The building is never only cosmetic. Each environment factor is tied to employee effectiveness and mood, so a nicer office is also a more productive one. That link is what makes the builder half and the business half pay into each other.

---

## 07. Employees

### Roles and skills

Every hire has a main **role**: Lead, Designer, Programmer, Artist or Marketer. On top of that they have **specialization** skills tied to kinds of work, such as 2D, 3D, Audio, System and Network. Products need the matching specializations. A 2D editor needs 2D skill, and an operating system needs several. Employees improve through experience, paid training courses and, since 1.8.8, mentoring by more skilled colleagues.

### Personality

Each person has exactly two traits, and pairs of traits get along well or badly. Compatibility is shown when hiring and decides whether a team works smoothly. Since Beta 1.3 employees also form friendships, so losing a team member hurts the rest of the team more. The trait names are written as jokes, which gives every hire a small story.

- **Positive traits:** Fast Learner, Big Brain, Independent, Humble, Capacitor, Walk It Off, This Is Fine, Skyscraper, Sunshine, RGB Thumb
- **Negative traits:** Stressed, Hypochondriac, Slow Eater, Nervous Bladder, Bum Leg, Forgetful, Cupholder, Neat Freak, Silent But Deadly, Walk Instead, Under The Weather
- **Neutral traits:** Night Owl, Born Leader, Firmware Inc, Super Focus, Unfazed, Just The Flu, Detached, Watch

> **Version note:** This trait list comes from the Alpha 11 modding data. Beta 1.8.36 removed "Old Sole" and added Immaculate, Claustrophobic and Paranoid, so the live list differs a little.

### Needs, mood and effectiveness

Employees need food, toilets, coffee, a quiet place to work, light, a good environment, a comfortable temperature and social time. Unmet needs lower mood and effectiveness and produce complaints. People also ask for raises, take vacations, age and retire. According to the wiki, effectiveness depends on environment, traits, leadership, benefits, team composition and basic needs.

- **Food.** A break room with fridge and coffee machine early on. Later a kitchen with a stove, refrigerator and serving trays run by cooks. Since 2024, conveyor belts can carry food from a central kitchen.
- **Benefits.** Pension, life and health insurance, set per team. Benefits raise appeal to applicants and change salary expectations (1.8.13–1.8.15, rebalanced in 1.8.33).
- **Hiring.** Spending more on recruitment brings more candidates. An applicant appeal score (Beta 1.5) reflects how attractive your company is.

---

## 08. Teams, leaders and staff

### Teams

Work is assigned to teams, not to individuals. You can have any number of teams of any size. The wiki recommends about 10–12 people per team. Larger groups on one project hit diminishing returns, and several teams can share a project. Each team has a leader. Since 1.8.31 teams can share a room.

Recommended team makeup grows with the era, because software gets bigger. These ratios come from an Alpha 10.5 wiki page and show the intended scaling.

| Product | 1980s | 1990s | 2000s | 2010s |
|---|---|---|---|---|
| Operating system (computer) | 4-8-1 | 7-14-1 | 8-16-1 | 8-16-1 |
| Game (not sports) | 2-3-2 | 2-4-2 | 4-8-7 | 5-8-7 |
| Game engine | 2-3-1 | 3-5-2 | 4-7-2 | 4-7-2 |
| Office software | 4-6-1 | 4-7-2 | 4-8-2 | 4-8-2 |
| 2D editor | 2-3-1 | 3-5-2 | 4-6-2 | 4-6-2 |
| Audio tool | 2-3-0 | 2-4-2 | 3-5-3 | 3-5-3 |
| 3D editor | n/a | 2-4-0 | 5-9-0 | 5-9-0 |
| Antivirus | n/a | 2-3-1 | 3-5-1 | 3-5-1 |

*Designers–programmers–artists. Alpha 10.5.1 data from the official wiki. Current numbers may differ.*

A common tip from the same page: artists are the hardest role to train, and a missing artist hurts development the most. Put a few artists in programmer teams rather than forming separate artist teams.

### Leaders

Leads with leadership skill run their team. Leads trained in HR can hire to targets per role, handle wages and complaints, and send people to training (education and hiring were split into separate HR specializations in 1.8.17). Beta 1.0 added lead designers. Beta 1.8 added a mistake system, so a weak project manager can make costly errors.

### Service staff

Staff are hired separately from employees, permanently or for a single job.

| Staff | Job | Temporary | Permanent / month |
|---|---|---|---|
| Cleaner | Removes dirt, which affects environment | $50/hour | $1,000 |
| Maintenance | Repairs furniture and lights | $100/hour | $1,500 |
| IT support | Repairs computers and electronics | $100 + $100/repair | $2,500 |
| Courier | Takes boxed copies from printing to customers. A permanent courier moves 54 boxes (2 pallets) a month. | $100 + $125/box | $2,000 |
| Receptionist | Greets visitors. Needed to receive deals. | n/a | $2,500 |
| Cook | Prepares food in a kitchen | n/a | $2,000 |
| Guard | Watches cameras from a surveillance desk | n/a | not listed |
| Accountant | Prepares yearly tax reports (Beta 1.5) | n/a | not listed |

*Costs from the wiki's Alpha 10.5.1 page. Guards and accountants arrived later, and no cost is documented for them.*

---

## 09. Making products

### Software types

The base game ships these software types, and mods can add more. Many types have categories, and each category splits users into three submarkets that different features appeal to.

| Type | Categories | Example features |
|---|---|---|
| **Operating system** | Computer, Console, Phone (phones from 1995) | Terminal, GUI, multitasking, networking, plug and play, 64-bit, touch, HD audio |
| **Game engine** | | 2D and 3D rendering, visual editor, physics, scripting, visual scripting, shaders, VR |
| **Game** | RPG, Adventure, Simulation, Sports, RTS, FPS | Text-based, 3D graphics, open world, multiplayer, MMO, mod support, cutscenes, motion capture |
| **2D editor** | | Pixel manipulation, brushes, image effects, video editing, video codec, stock library |
| **3D editor** | | Vertex editing, animation, sculpting, particles, liquid simulation, PBR, distributed rendering |
| **Audio tool** | | Recording, music editor, virtual instruments, sound libraries, autotune |
| **Office software** | | Word processor, WYSIWYG, spreadsheet, charts, presentations, scripting, online backup |
| **Antivirus** | | File scan, firewall, background scan, mail scan, virus database |
| **CMS** | Web Publishing, Financial, Workflow | WYSIWYG, widgets, statistics, document generation, work delegation |

*From the official wiki (2020 pages). Every type also has a QA feature that trades development time for stability and usability. Hardware is a separate track (section 11).*

### Products depend on each other

This is the game's most distinctive design idea. Products are not standalone. A game's features need matching features in the engine it is built on, and engine features need matching features in the operating system. Engine asset features need tools: 2D assets need a 2D editor with pixel manipulation, 3D assets need a 3D editor with vertex editing. Every product targets an operating system, and as the wiki puts it, when people stop buying an OS line they also stop buying the software for it.

```mermaid
flowchart LR
    ed2d["2D Editor<br/><small>sprites, textures, video</small>"]
    ed3d["3D Editor<br/><small>models, animation</small>"]
    audio["Audio Tool<br/><small>music, sound effects</small>"]
    engine["Game Engine<br/><small>licensable framework</small>"]
    game["Game<br/><small>RPG · RTS · FPS · Sports …</small>"]
    apps["Standalone apps<br/><small>Office · Antivirus · CMS</small>"]
    os["Operating System<br/><small>Computer · Console · Phone<br/>every product targets an OS, so OS market share caps what its software can sell</small>"]
    ed2d -- "2D assets" --> engine
    ed3d -- "3D assets" --> engine
    audio -- "audio assets" --> engine
    engine -- "game features" --> game
    os -- "3D · networking · audio" --> engine
    os -.-> apps
```

Owning the whole stack lets you unlock features early and cut rivals off. Engines and operating systems can also be licensed to other companies, so a platform becomes its own revenue stream.

### Features and the tech clock

Features unlock by year, following real computing history. Alpha 11 replaced the old evolution trees (for example PC speaker, then 8-bit audio, then HD audio) with **tech levels**, so one feature such as "Audio" improves over time. Unlock years from the wiki give a feel for the pacing:

| Year | Unlocks |
|---|---|
| 1975 | OS graphical interface |
| 1984 | 8-bit audio, engine scripting |
| 1985 | Networking, plug and play |
| 1988 | HD audio |
| 1990 | Multiplayer games |
| 1991 | Auto-update, visual scripting |
| 1993 | 64-bit operating systems |
| 1994 | Engine physics |
| 1995 | Phone operating systems |
| 1996 | Advanced shaders |
| 1997 | Open-world games |
| 1998 | MMOs |
| 1999 | Shadows |
| 2000 | Touch input |
| 2010 | VR |

### The data model underneath

Software types are plain-text data files, which is how one developer can balance decades of technology and how modders add new products. A simplified view of the fields:

```text
SoftwareType
  IdealPrice, Popularity, Retention, OptimalDevTime, Random
  OSSupport, InHouse, Iterative, Categories, 3 submarket names
  # Operating system: OptimalDevTime 75, Retention 72, Random 0
  # Games: OptimalDevTime 40, Random 0.5 · RPG: Popularity 0.6, Retention 24

Feature
  Spec        2D | 3D | Audio | Network | System …   # which specialization does the work
  CodeArt     0 = all art … 1 = all code
  Submarkets  three weights, normalized              # who the feature appeals to
  Server      Mbps per active user × (1 + log10(year − 1969))
  Level       1–2 serve submarkets · 3 = scripted bonus feature
  Unlock, DevTime, Dependencies, Optional
```

Two details stand out. An OS takes almost twice as long to make as a game and keeps its users three times as long as an RPG. Games carry randomness in how they land, while operating systems carry none. Server load per user also grows over the decades, so an online feature costs more bandwidth per player in 2020 than in 1985.

### Development phases

| Phase | What happens |
|---|---|
| **Design** | You write a design document. Pick the type, category, target operating systems, engine and features. Designers turn it into a plan. Staying in design too long wastes progress. |
| **Alpha** | Programmers and artists work through the code and art. Each feature's code/art split decides who does the work. Peer reviews (Alpha 10.2) can cut bugs and raise quality. |
| **Beta** | Bug fixing and polish. Releasing early with many bugs hurts satisfaction, sales and contract pay. |
| **Release** | Set the price, choose digital or physical copies, and launch. Since 1.8.31, a dynamic customer review system replaces the old quality and creativity labels. |
| **Live** | Support teams answer tickets and fix bugs. Since Beta 1.0 you can ship updates that raise tech levels, sell add-ons, and run subscription software. Successful products become franchises with sequels. |

---

## 10. Marketing and distribution

### Marketing

Marketers build awareness and hype before launch and keep products visible after it, through press releases and paid campaigns. Awareness climbs through named tiers such as "Prominent" and "Widespread". Fans build up per software category, so a company known for RPGs has an easier time with its next RPG. Guides recommend a dedicated marketing team (one lead plus nine or ten marketers) that serves every project. Marketing deals for other companies have a daily quota, and about 70% fulfillment keeps the client happy.

### Physical copies

Boxed copies are printed in a print room, stacked on pallets, moved by conveyor and picked up by couriers. Print volume, parking and courier shifts become a small logistics problem. The Overhaul update adds box art for all software.

### Digital distribution and servers

- **Servers.** You place server racks, link them in a room, and use them for online product features, source control and hosting. Bandwidth costs money each month.
- **Your own store.** Since Beta 1.2 you can run your own digital storefront, which you must support. You can also sell other companies' products on it for a cut. The cut can be renegotiated monthly, and being a company's only online distributor gives you leverage.
- **Hosting deals.** Other companies pay you to host their software. Alpha-era wiki figures: $2–5 per Mbps paid to you against about $2 per Mbps in internet bills.
- **Coming in the Overhaul.** Server products with bandwidth, durability, power and security stats, plus DDoS attacks.

---

## 11. Hardware and manufacturing

Hardware arrived in Alpha 11.7 (October 2020) and turned part of the game into a factory builder.

- **Design.** You design a product's look in a hardware design editor, attaching parts and choosing colours and materials. Since 1.8.34 you can also place your designs in the office as decor.
- **Components and processes.** Each hardware type has components with a price and build time, and processes that turn inputs into outputs until one produces the final product. Components depend on product features.
- **Production lines.** Assemblers connected by conveyor belts, in three tiers since Beta 1.2.2. Pallets have connected to conveyors automatically since 2026.
- **Sales.** Hardware is physical only, with no digital sales. Console and phone operating systems connect hardware back to the software stack.

> **Design read:** Manufacturing gives late-game players a spatial optimization puzzle, similar to Factorio on a small scale, at the point where the software loop has become routine.

---

## 12. Market and finance

### Competitors

The market is simulated and randomly populated. AI companies of different types appear over time, release products, license each other's platforms, go public, get bought and go bankrupt. Since 1.8.27 AI firms also consider how old a technology is.

### Ways to make money

| Source | How it works |
|---|---|
| Contracts | Short jobs for quick early cash: logistics applications, websites, game assets, embedded systems. Each has quality and deadline requirements. |
| Products | Sales, subscriptions, add-ons and franchises. |
| Licensing | Other companies build on your engines and operating systems. |
| Deals | Offers that arrive through reception, so you need a receptionist and desk. There are six types: design, development, support, marketing, hosting and print jobs. More and better deals come with higher reputation. |
| Publishers | Since Beta 1.8 you choose publisher deals. Relationships give bonuses, and publishers set deadlines. |
| Distribution | Hosting and selling other companies' software through your servers and store. |
| Stocks | Buying shares in rivals and collecting their value. |

### Stocks, takeovers and subsidiaries

Since Alpha 11.5 (March 2020) companies hold real shares. You choose whether to list your company and how many shares to offer. Holding more than half of a company allows a hostile takeover. Since Beta 1.6, AI companies cannot dilute shares while another company holds over 50%. Bought companies become subsidiaries that can specialize in product types (1.8.12). The Overhaul update adds subsidiary CEOs.

### Money management

- Bank loans, yearly taxes with tax reports prepared by accountants, and offshore accounts (Beta 1.5).
- Patents and an intellectual-property trade event in the timeline. The scripting system can also start lawsuits.
- In 2024 money and simulation math moved to 64-bit numbers, which gives late-game fortunes room to grow.

Early-game reference points from a 2020 guide: rent and utilities ran about $700 at the start, and one rookie developer cost about $2,000. The guide's target for the first stretch was to double the starting money, to roughly $50,000.

---

## 13. Delegation and automation

Delegation is how the game scales. Without it, a large company would mean hundreds of small decisions every month. With it, the player designs the system that makes those decisions.

- **HR.** Trained leads hire to role targets, handle wages and complaints, and send staff to training.
- **Project management.** A project window assigns teams to development, support, pre-launch marketing and post-launch marketing. Global project-management setups can be saved and loaded (1.8.22).
- **Scheduling.** Scheduled updates (Beta 1.1.13) and ordering automation (Beta 1.8).

A 2020 community recipe for a self-running team: hire and train a lead in HR, give them the leader role, set hiring targets of four programmers, three artists and two designers, tick the options to handle wages and complaints, assign the team to every phase of one project, and feed it a few easy contracts. After three or four contracts the team runs on its own.

> **Design read:** Automation is the late-game reward. The player who micromanaged a five-person studio becomes a player who designs an organization. That shift keeps the game's character changing as the company grows.

---

## 14. Multiplayer and modding

### Multiplayer

Since Beta 1.7 (official 13 November 2023), up to four players can share one map. They can compete or cooperate by delegating work, manufacturing jobs and server hosting to each other. The Steam version supports online, LAN and cross-platform play. The itch.io build is LAN only.

### Modding

- **Data mods** in the game's plain-text TyD format: software types, categories, features, add-ons, hardware manufacturing chains, company types, personalities and name generators.
- **Scripted features** in SIPL, the game's scripting language, with hooks for release, end of day, after sales, new copies and work changes.
- **Furniture, materials and hardware looks** through in-game editors. The furniture editor generates LODs automatically.
- **Code mods** in C#, which since 2026 can also do networking and create HTML-like UI.
- **Steam Workshop** for mods and building blueprints, plus community translations.
- **Debug console** with commands for money, time, employees, fires, burglars and mod testing.

---

## 15. What makes it fun

The appeal comes from how the systems connect more than from any single system. These are the main sources of fun, each tied to the mechanic that produces it.

### Two games that pay into each other

The office is both a creative canvas and a machine. Decorating and laying out rooms has a real effect on output, so time spent building never feels like time away from the strategy game. One reviewer described playing it like a Sims game set in a developer studio, inventing stories about the people in the office.

*Mechanic:* environment stats feed effectiveness · *Feeling:* pride, creative ownership

### Living through the history of computing

You start with text adventures and terminal operating systems and watch GUIs, networking, 3D, phones and VR arrive. Players bring their own knowledge of what is coming, so planning a 3D engine before the 1990s feels like smart foresight. The nostalgia adds flavour.

*Mechanic:* features unlock by year, team sizes grow by era · *Feeling:* foresight, nostalgia

### Owning the stack

Because products depend on each other, a decision made in 1984 can pay off in 1995. Building your own OS and engine unlocks features for your games, earns licence income and makes rivals depend on you. Strategy comes from the structure itself, with no scripting needed.

*Mechanic:* cross-product dependencies, OS market share, licensing · *Feeling:* leverage, long-term payoff

### Growing from doer to CEO

The game changes as you grow. Early on you place every chair and pick every feature. Later you train leaders, set policies and watch the organization run. Each stage feels different, which extends the life of a single save.

*Mechanic:* leaders, HR, project management · *Feeling:* visible growth, mastery

### People with personalities

Two joke traits per employee, compatibility between them, friendships and needs turn staff into characters. A star programmer with Nervous Bladder is a layout problem and a small comedy at the same time.

*Mechanic:* traits, compatibility, friendships, needs · *Feeling:* attachment, emergent stories

### Puzzles at every scale

Room layout, noise and heat, team ratios, server bandwidth, print logistics and conveyor lines are all optimization problems. Players can always find something to tune.

*Mechanic:* many small, linked systems · *Feeling:* tinkering, flow

### Many ways to make money

Contracts, products, licensing, deals, hosting, a storefront, printing, publishing, stocks and takeovers. Different players build very different companies, and a failed product does not end the run.

*Mechanic:* parallel revenue streams · *Feeling:* player expression, resilience

### A fresh market every run

The randomized market and AI company spawns mean a different set of rivals and openings each game. Combined with sandbox freedom and mods, that drives replay.

*Mechanic:* simulated, randomized market · *Feeling:* discovery, replayability

### Calm pacing with real stakes

Pause and speed controls keep it relaxed, while monthly salaries, rent and bills keep decisions meaningful. Itch.io lists the typical session length as "days or more".

*Mechanic:* real-time with pause, monthly costs · *Feeling:* low stress, steady tension

---

## 16. Weak spots

- **Snowballing economy.** A 2019 reviewer reported nearly unlimited money once you learn the systems, and a rough €1 billion after ten in-game years on an OS strategy. Balance has been reworked many times since, including major passes in Beta 1.8.4.
- **Late-game repetition.** Once a product line works, the game can become routine. Large late-game saves can also slow down.
- **Opaque feedback.** It is not always clear why someone is unhappy. The same reviewer had employees stay lonely despite lounges, a canteen and team meetings.
- **Very long Early Access.** On Steam since 2015 and still in Beta. Big overhauls (Alpha 9, Alpha 11, the coming Overhaul) have broken saves.
- **Thin documentation.** Most official wiki pages date from 2018–2020, so new players rely on the in-game tutorial, Discord and Reddit.
- **Language support.** Steam lists only English. Other languages come from community and machine translation.

---

## 17. Genre peers

| Game | Focus | What Software Inc. shares or adds |
|---|---|---|
| Game Dev Tycoon | Game studio, menu-driven, fixed office stages | Same industry fantasy. Software Inc. adds a free-form building, a people simulation and the whole software stack. |
| Mad Games Tycoon 2 | Game studio with a buildable office | Closest peer on building. Software Inc. covers more of the industry, with operating systems, tools, hosting and markets. |
| Prison Architect | Free-form building with needy inmates | The construction model and room-based needs. |
| The Sims | Individual needs and personalities | Needs, traits and relationships, applied to a workforce. |
| Theme Hospital | Comedic building management | Light humour and staff-plus-facility management. |

*A 2019 reviewer noted it is not a Game Dev Tycoon clone. Expect a slower, more systemic game.*

---

## 18. Development history

Built by one developer over more than eleven years, with frequent public patches. Dates come from the game's Steam announcements.

| Date | Version | What it added |
|---|---|---|
| May 2015 | Early Access | Steam release |
| Nov 2015 | | Developer goes full-time |
| 2016 | Alpha 7–8 | Cars and commuting improvements |
| 2017 | Alpha 9 | Reworked alpha and beta phases, mandatory specializations, noise rework, finance view |
| 2018–19 | Alpha 10 | Peer reviews, temperature overhaul, weather, slanted roofs, code modding, paths |
| 2019–21 | Alpha 11 | Core mechanics overhaul, real shares and hostile takeovers, tasks and rewards, conveyors and hardware, graphics upgrade |
| Apr 2022 | Beta 1.0 | Add-ons, software updates, subscriptions, lead designers, hardware design editor |
| Sep 2022 | Beta 1.2 | Your own digital store, three conveyor tiers |
| Oct–Dec 2022 | Beta 1.3 | Atriums and balconies, burglars and security, friendships |
| Early 2023 | Beta 1.4 | New character model, building materials overhaul |
| Apr 2023 | Beta 1.5 | Taxes, accounting, offshore accounts, bank loans |
| May 2023 | Beta 1.6 | Company logos and yearly awards |
| Nov 2023 | Beta 1.7 | Online multiplayer for four players, achievements (Jan 2024) |
| May 2024 | | 64-bit money and simulation, conveyor-fed kitchens |
| Sep 2024 | Beta 1.8 | Publishers, project-management mistakes, ordering automation |
| 2024–25 | 1.8.x | Mentoring, benefits, subsidiary specialization, elevator shafts, dynamic customer reviews |
| Apr 2026 | 1.8.36 | "Garbage update": air quality, paper trash, food spills |
| Aug 2026 | 1.8.42 | Latest numbered build |
| Upcoming | Overhaul | Campaign mode, server products, box art, subsidiary CEOs, rooms in rooms. Breaks saves. Announced 17 Nov 2026 as very close but slipping past December. Tied to the 1.0 release. |

---

## 19. Lessons for designers

- **Make content data.** Software types, features, company types and personalities live in text files. A solo developer can balance decades of technology that way, and modders can extend it.
- **Link products to each other.** The OS → engine → game web turns a list of products into a strategy, with very little extra content.
- **Let the calendar do the level design.** Year-gated features and growing team sizes raise difficulty and scope without new levels or maps.
- **Make automation the late-game reward.** Turning micromanagement into management keeps a long save from turning into a chore.
- **Give the builder a mechanical payoff.** If light, noise, heat and air change output, decorating becomes part of the strategy.
- **Write characters cheaply.** Two funny traits and a compatibility rule create stories without dialogue or scripting.
- **Offer several money engines.** Parallel revenue streams support different play styles and let players recover from bad launches.
- **Plan for scale early.** Software Inc. moved to 64-bit money late in development, and late-game performance is a recurring complaint.

---

## Sources and confidence

Facts about store data, version history and recent features come from current sources (Steam, itch.io, Steam announcements) and are reliable. Many mechanic details and all dollar figures come from official wiki pages last updated between 2018 and 2020, for Alpha 10 and 11. They show how the systems were designed but may not match current balance. The "Design read" notes and the fun analysis are interpretation.

- [Steam store page](https://store.steampowered.com/app/362620/Software_Inc)
- [itch.io page](https://coredumping.itch.io/software-inc) and [devlog](https://coredumping.itch.io/software-inc/devlog)
- [Steam announcements feed](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=362620&count=300&feeds=steam_community_announcements)
- [Developer's About page](https://softwareinc.coredumping.com/about/)
- [Official wiki](https://softwareinc.coredumping.com/wiki/index.php/Main_Page): [Software Types](https://softwareinc.coredumping.com/wiki/index.php/Software_Types), [Operating System](https://softwareinc.coredumping.com/wiki/index.php/Operating_System), [Game Engine](https://softwareinc.coredumping.com/wiki/index.php/Game_Engine), [Game](https://softwareinc.coredumping.com/wiki/index.php/Game), [CMS](https://softwareinc.coredumping.com/wiki/index.php/CMS)
- Wiki: [Teams](https://softwareinc.coredumping.com/wiki/index.php/Teams), [Staff](https://softwareinc.coredumping.com/wiki/index.php/Staff), [Deals](https://softwareinc.coredumping.com/wiki/index.php/Deals), [Stocks](https://softwareinc.coredumping.com/wiki/index.php/Stocks), [Contract Work](https://softwareinc.coredumping.com/wiki/index.php/Contract_Work)
- Wiki: [Quickstart Guide](https://softwareinc.coredumping.com/wiki/index.php/Quickstart_Guide), [Beginner's Tips](https://softwareinc.coredumping.com/wiki/index.php/Beginner%27s_Tips), [Project Management](https://softwareinc.coredumping.com/wiki/index.php/Project_Management)
- Wiki: [Modding](https://softwareinc.coredumping.com/wiki/index.php/Modding), [Data Modding](https://softwareinc.coredumping.com/wiki/index.php/Data_Modding), [Console](https://softwareinc.coredumping.com/wiki/index.php/Console)
- [RAWG user reviews](https://rawg.io/games/software-inc/reviews) (two 2019 Steam reviews)
- Published version: [Software Inc. GDD artifact](https://claude.ai/artifact/VDEFXirZeyTwedfa8oYcGB)
