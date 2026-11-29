# Scaling Law

A building tycoon about running an AI lab from 2011 onward: build the office and the datacenter, hire people, research techniques, train models and sell them. Design: [docs/llm-lab-gdd.md](docs/llm-lab-gdd.md). Plan: [docs/milestone-plan.md](docs/milestone-plan.md).

Current milestone: **M2 Vertical slice** ([plan](docs/m2-plan.md)). The main page is the game: start in 2017, hire, research, buy chips, plan and train runs, sell an API and race one rival, with the office and datacenter map on screen. The map is still the fixed M0 layout, but staff sit at their desks and racks light up with the chips you own. `prototype.html` shows the same panels in plain columns, as a debug view.

## Quick start

Needs Node 22 or later and pnpm 10 (`corepack enable` sets up pnpm).

```sh
pnpm install
pnpm check        # typecheck, validate data, run tests, build the web client
pnpm dev          # the game at http://localhost:5180, debug view at http://localhost:5180/prototype.html
```

Controls: Space pauses, 1 / 2 / 3 set 1× / 2× / 4×, F5 quick-saves, F9 quick-loads. Scroll to zoom, drag to pan.

## Commands

| Command | What it does |
|---|---|
| `pnpm check` | Everything CI's main job runs: typecheck, data validation, unit tests, web build |
| `pnpm test` | Unit tests (Vitest). `pnpm test:watch` to keep them running |
| `pnpm validate-data` | Validate `data/*.toml`. Add `--mod path/to/mod` to check a mod on top |
| `pnpm field-clock` | Compare technique years in `data/` with the GDD appendix |
| `pnpm determinism` | Run the fixed determinism scenario and print fingerprints |
| `pnpm headless --ticks 50000` | Run the sim without a client. See `tools/src/headless.ts` for options |
| `pnpm bot:historical` | Run the historical bot (follows the real compute curve) and print the year each capability unlocks |
| `pnpm calibration` | Print the loss and quality table for the historical frontier (gate G0). `--csv out.csv` for a spreadsheet |
| `pnpm e2e` | Check that Chromium and Firefox produce the same saves as Node, and smoke-test the game and prototype pages (needs `pnpm exec playwright install chromium firefox` once) |
| `pnpm desktop:start` | Build the client and run it in Electron |
| `pnpm desktop:dev` | Electron pointed at the running `pnpm dev` server |
| `pnpm desktop:dist` | Package a desktop build for this OS into `packages/desktop/release/` |

## Layout

```text
packages/sim/      simulation core: pure TypeScript, no rendering, DOM or Node APIs
packages/client/   PixiJS map, React interface, sim Web Worker; builds for web and desktop
packages/desktop/  Electron shell and file saves
tools/             headless runner, historical bot, calibration table, data validator, field-clock checker, determinism check
data/              base content in TOML (also the first "mod")
art/               notes on the art pipeline; character parts are drawn in code
docs/              GDD, milestone plan, ADRs, glossary, style guide
e2e/               browser determinism and prototype smoke tests (Playwright)
```

## How it fits together

The sim advances in fixed ticks (5 in-game minutes each). It never reads real time, `Math.random` or engine math functions, so the same seed and the same commands always give the same state on every machine and browser. The client runs it in a Web Worker, turns real time into ticks at the chosen speed, renders read-only frames and sends commands back. Saves are deflated JSON snapshots of the sim state with a version header and migrations. Details are in [docs/adr](docs/adr).

## CI

`.github/workflows/ci.yml` runs on every push: typecheck, data validation, field-clock check, tests and the web build; the determinism scenario on Linux, Windows, macOS, Chromium and Firefox with a job that compares all five; a Windows Electron build uploaded as an artifact; and on `main`, a deploy of the web build to GitHub Pages. Pages has to be switched on once in the repository settings (Settings → Pages → Source: GitHub Actions).
