# 0007. Versioned, deflated JSON snapshots for saves

**Status:** Accepted, M0 (Dec 2026)

## Context

Early Access players keep saves across updates (promised from M4). Determinism checks compare saves byte for byte across engines.

## Decision

- A save is an 8-byte header (`SLAW`, uint16 version, uint16 flags) followed by `deflate(JSON.stringify(state))`.
- `JSON.stringify` output is fully specified by ECMAScript and the state's key order is fixed by construction. Compression uses fflate, plain JavaScript, so the bytes are the same everywhere (unlike `CompressionStream`, which depends on the browser's zlib).
- `migrations[n]` turns a version-n state into version n+1. Loading applies them in order and rejects saves from newer versions.
- `packages/sim/test/saves/` is the save library. Every file must load and keep running in CI forever. New fixtures are added at each milestone end and whenever the version changes; existing ones are never replaced.
- The desktop shell stores saves in the user-data `saves` folder; the web build uses one localStorage slot.

## Consequences

- Saves are readable for debugging (inflate and look at the JSON).
- The JSON grows with the state. When long saves get large (checked nightly from M3), hot arrays can switch to typed-array encodings inside the same container, behind a version bump.
- Content is not stored in saves; a save references content ids. Loading with different mods will need a compatibility check (M4, with mod loading).
