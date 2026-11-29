# Art

Scaling Law has no artist, so the art is built to be made by the team (see [the style guide](../docs/style-guide.md)).

- **Characters** are assembled in code from parts in `packages/client/src/map/character.ts`. The sim picks part indices (`Look`); variant counts live in `LOOK_VARIANTS` in `packages/sim/src/staff.ts`. To add a hair style, add a case in `drawCharacter` and raise the count.
- **Furniture, racks and rooms** are drawn in code in `packages/client/src/map/scene.ts` from the palette in `palette.ts`.
- **Vector source files** for anything drawn by hand (icons, logo drafts, store-art briefs) go in this folder as SVG, named `kebab-case.svg`.
- **Icons** will come from an open icon library, credited where the licence asks.
- **Store art and logo** are commissioned from a freelance illustrator at the end of M2.

AI-generated images may be used for placeholders and style exploration only, never in a shipped build.
