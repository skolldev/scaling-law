# 0002. A pure simulation core run in a Web Worker

**Status:** Accepted, M0 (Dec 2026)

## Context

We need to run the game headless for tests, balance bots, the historical bot and nightly long saves, and keep the door open for lockstep multiplayer. The UI thread must stay smooth with thousands of racks later.

## Decision

`@scaling-law/sim` contains all game rules and state and nothing else: no rendering, DOM, Node APIs or real time. Its TypeScript config has no DOM or Node types, and `test/purity.test.ts` rejects banned APIs.

- `SimState` is plain JSON data. `Sim.step()` is the only thing that changes it.
- Outside code sends `Command`s, scheduled for a tick. The view, bots, tests and replays use the same commands.
- The sim emits `SimEvent`s as output only.
- In the game, the sim runs in a Web Worker (`packages/client/src/sim/sim.worker.ts`). The worker turns real time into ticks and posts read-only frames to the UI thread.
- In Node, tools and tests run it directly.

## Consequences

- Headless runs are fast (well under a microsecond per tick in M0).
- The view can never desync the state by poking it.
- Frames are copied across the worker boundary; once state is large, frames must send only what the view shows (typed arrays for hot data, per the risk register).
