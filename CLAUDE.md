# Contributor guide

Read this before changing code. It applies to people and to coding agents.

## Before you push

Run `pnpm check`. It must pass. If you touched the sim, also run `pnpm determinism`; if you touched anything the browser runs, `pnpm e2e`.

## Rules for `packages/sim`

The sim must stay deterministic and platform-free. `packages/sim/test/purity.test.ts` enforces most of this.

- No `Math.random`. Use the sim's `Prng` (state lives in `SimState.rng`).
- No `Math.exp/log/pow/sin/cos/...` and no `**`. Use `dmath`. `+ - * /`, `Math.sqrt`, `floor`, `round`, `abs`, `min`, `max` are fine.
- No real time (`Date`, `performance`, timers), DOM, Node APIs, network or locale formatting.
- Money is integer cents (`Cents`). Go through `addCents`/`subCents`/`mulCents` so debug builds catch overflow.
- State is plain JSON data: no classes, `Map`, `Set`, `undefined` fields or functions in `SimState`. Iterate in a fixed order.
- Change state only inside `Sim.step()`, or `Sim.applyCommands()` (step's first phase on its own, used while paused). Outside code sends `Command`s; the view only reads.
- Changing the shape of `SimState`: bump `SAVE_VERSION`, add a migration in `save.ts`, and keep every file in `packages/sim/test/saves/` loading. Add a new fixture with `pnpm --filter @scaling-law/tools make-save-fixture --name <name>` at milestone ends. Never replace an existing fixture.
- Changing `dmath` or `Prng` output changes recorded snapshots and breaks old replays. Do it on purpose only, and say so in the PR.

## Content

All content lives in `data/*.toml`, one file per type, validated by schemas in `packages/sim/src/content/schema.ts`. Add a field to the schema before using it in data. Numbers marked placeholder in comments are balance proposals. Technique names and years must match the GDD appendix (`pnpm field-clock`). No real lab, chip, model or person names (GDD section 19).

## Client

The client never imports sim internals to mutate state. It talks to the worker through `src/sim/protocol.ts`. Map colours and sizes come from `src/map/palette.ts`, which mirrors `docs/style-guide.md`; change both together. AI-generated images are never shipped (see the art track in the milestone plan).

## Writing

Player-facing text is plain English, short sentences, no jargon without a tooltip. Jokes stay affectionate and take no side on AI policy (GDD section 15).

## Decisions

Significant technical decisions get a short ADR in `docs/adr/`. Terms used in code are defined in `docs/glossary.md`; use those names.
