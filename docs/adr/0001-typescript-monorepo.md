# 0001. TypeScript everywhere in one pnpm workspace

**Status:** Accepted, M0 (Dec 2026)

## Context

Two engineers and a designer. Most of the game is interface (tables, charts, planners), the map is 2D, and we want playtests by link from M1. Plan section 2.

## Decision

TypeScript for the sim, client, desktop shell and tools, in one git repository organized as a pnpm workspace: `packages/sim`, `packages/client`, `packages/desktop`, `tools`. Packages import each other's TypeScript source directly (`exports` points at `src/index.ts`); there is no separate library build step. Strict compiler settings including `noUncheckedIndexedAccess`.

## Consequences

- One language and one CI pipeline. Shared types across the worker boundary.
- Vite, Vitest and tsx all consume the source directly, so changes show up without rebuilding packages.
- If a package is ever published, it needs a build step then.
- No native engine features (scene editor, built-in physics). We decided we do not need them: players build every level.
