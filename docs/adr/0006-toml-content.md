# 0006. Content in TOML files with schema validation

**Status:** Accepted, M0 (Dec 2026)

## Context

The main lesson from Software Inc.: all content in data. The designer writes content, and modders will too. Both need comments and clear errors.

## Decision

- One TOML file per content type under `data/`: `techniques`, `chips`, `capabilities`, `data_sources`, `traits`, `rivals`, `eras` and `names`. List types use arrays of tables named after the type (`[[technique]]`).
- Zod schemas in `packages/sim/src/content/schema.ts`, strict (unknown fields are errors, so typos fail).
- `loadContent(files)` is pure: it takes file text, not paths, so it runs in Node, in the worker (bundled data) and on mod folders. It checks schemas, unique ids, cross-references (prerequisites, required techniques and data, trait clashes), prerequisite cycles and era continuity.
- Errors carry file, line and field (`data/eras.toml:11: era[1] (b).start_year: Expected number, received string`). TOML parsers do not report value positions, so `locate.ts` maps value paths to lines by scanning headers and keys.
- Files load in order and a later entry with the same id replaces an earlier one. The base game is the first mod.
- `pnpm validate-data` runs in CI. `pnpm field-clock` compares technique years with the GDD appendix.

## Consequences

- Content changes need no code changes unless they add a field.
- The line locator handles the TOML subset we use; exotic TOML (dotted keys across tables, multi-line inline arrays of tables) falls back to the nearest parent line.
