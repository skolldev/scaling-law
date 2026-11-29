# 0003. Deterministic simulation rules

**Status:** Accepted, M0 (Dec 2026)

## Context

Replays, save repro, balance bots and future multiplayer all need the same inputs to give the same outputs on every machine and browser engine. Retrofitting this later is much harder than starting with it.

## Decision

- **Fixed tick.** The sim only advances in whole ticks and never reads real time.
- **Seeded PRNG.** `Prng` (sfc32, 32-bit integer ops only) with its state inside `SimState`. No `Math.random`.
- **Our own math.** The spec lets engines approximate `Math.exp`, `log`, `pow`, `sin`, `cos` and the `**` operator, and V8 and SpiderMonkey differ in the last bits. `dmath` implements `exp`, `log`, `log2`, `log10`, `pow`, `sin` and `cos` from `+ - * /` only, which IEEE 754 makes exact. `Math.sqrt`, `floor`, `round`, `abs`, `min`, `max` are exact by spec and allowed.
- **Integer money.** Cents in plain numbers, exact to 2^53 − 1 cents (about $90 trillion). Debug builds check every money operation.
- **Fixed iteration order.** Arrays in id order; no iteration over `Map`/`Set` in state.
- **Command order.** Commands apply at the start of their tick, in (tick, sequence) order.

## How it is checked

- `pnpm determinism` runs a fixed 40,000-tick scenario with hires, fires, cash grants, a rejected command and time-stretch changes, then fingerprints the save and the output of `dmath` over 120,000 inputs.
- CI runs it on Linux, Windows and macOS, and the Playwright test runs it in Chromium and Firefox. A final job checks all fingerprints are equal.
- Unit tests check that a save/load in the middle of the scenario gives the same final save as running straight through.

## Consequences

- Anyone writing sim code must follow `CLAUDE.md`. The purity test catches most mistakes.
- `dmath` is slightly slower than native math and accurate to a few ulps rather than correctly rounded. That is fine for balance.
- Changing `dmath` or `Prng` changes outputs; old replays will diverge. Snapshots in the tests make such changes visible.
