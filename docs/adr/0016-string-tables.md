# 0016. Player-facing text lives in string tables

**Status:** Accepted, M2 step 1 (Nov 2026).

## Context

The milestone plan (section 12) asks for all player-facing text in string tables from M2, so that localization in 1.0 is translation, not engineering. At the end of M1 every sentence was written inline in the prototype's panels, log and end screen.

Translators need plain text with named slots, and plural forms that differ between languages. The client already runs in browsers and Electron, where `Intl.PluralRules` gives the plural rules for every language we plan to ship.

## Decision

- **One table per language** in `packages/client/src/strings/`. `en.ts` is the base table. Keys are flat and dotted by where the text shows (`planner.start`, `event.runFinished`). TypeScript derives the key type from the English table, so a missing or misspelt key is a type error.
- **Entries** are a template string, or plural forms (`one`, `other`, and `few`/`many` where a language needs them) chosen from the `count` variable with `Intl.PluralRules`. Templates use `{name}` slots. Values are formatted before they go in (money, numbers, dates), so the table holds words only.
- **Lookup** is `t(key, vars)` from `strings/index.ts`. A translation is a partial table over the same keys; missing keys fall back to English. A slot with no value stays visible as `{name}` so it gets noticed.
- **A test guards it.** `packages/client/test/hardcoded-text.test.ts` scans the client's TSX and fails on text written straight into JSX: text between tags, text attributes (`title`, `aria-label`, `placeholder`, `alt`, and our own `label`, `hint`, `name`), and string literals inside JSX expressions.
- **Content names stay in content.** Technique, chip, capability, era and rival names come from `data/*.toml`. Translating content is a content-file job (a per-language overlay, like a mod) and is decided later.

## Known gaps

- **Text from the sim.** About 40 messages are still English text made in `packages/sim`: command rejection reasons (`commandRejected.reason`), the planner's warnings and problems, and post-training problems. The client shows them as they come. The fix is for the sim to return a message code and values, which the client looks up; that changes event and planner shapes and is its own change.
- **Names held in the sim.** Role names (`ROLE_INFO`) and milestone names (`MILESTONES`) are English constants in `packages/sim`, not content files. They should move to content or to string-table keys with the sim messages.
- **Number suffixes.** `format.ts` writes K, M, B and T itself. Translation should switch it to `Intl.NumberFormat` compact notation.
- **Lists** join with the table's separator (`format.listSeparator`). `Intl.ListFormat` is the better tool once there is a second language.

## Consequences

- Writing a new panel means adding keys to `en.ts`. The test fails until the text is moved.
- Sentences are whole entries with slots, not concatenated fragments, so word order can change per language. A few entries end in a space or start with " · " where they sit next to other text; translators need to keep that.
- The prototype debug page uses the same panels, so it is covered too.
