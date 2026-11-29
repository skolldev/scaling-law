# Architecture decision records

Short records of decisions that shape the code. One file per decision, numbered, never deleted: a reversed decision gets a new record that supersedes the old one.

Template: **Status** (proposed, accepted, superseded by NNNN), **Context**, **Decision**, **Consequences**.

| # | Decision | Status |
|---|---|---|
| [0001](0001-typescript-monorepo.md) | TypeScript everywhere in one pnpm workspace | Accepted |
| [0002](0002-pure-simulation-core.md) | A pure simulation core run in a Web Worker | Accepted |
| [0003](0003-determinism.md) | Deterministic simulation rules | Accepted |
| [0004](0004-rendering-pixi-react.md) | PixiJS for the map, React for the interface | Accepted |
| [0005](0005-electron-desktop-shell.md) | Electron as the desktop shell | Accepted |
| [0006](0006-toml-content.md) | Content in TOML files with schema validation | Accepted |
| [0007](0007-save-format.md) | Versioned, deflated JSON snapshots for saves | Accepted |
| [0008](0008-2d-art-direction.md) | 2D top-down flat vector art made by the team | Accepted |
| [0009](0009-time-model.md) | Fixed ticks, a staff day and an era-scaled calendar | Accepted |
| [0010](0010-loss-calibration.md) | Players see a quality score; late capabilities are gated by techniques and data (gate G0) | Accepted |
| [0011](0011-api-market.md) | API prices follow quality against the frontier | Accepted |
| [0012](0012-post-training-step.md) | Post-training is its own step with its own run slot | Accepted |
| [0013](0013-investor-milestones.md) | Investor milestones, the end of the game and the score | Accepted |
| [0014](0014-planner-plan-options.md) | The planner offers plan options for a training budget | Accepted |
| [0015](0015-research-payoff-and-run-report.md) | Research shows its payoff and every run leaves a report | Accepted |
| [0016](0016-string-tables.md) | Player-facing text lives in string tables | Accepted |
