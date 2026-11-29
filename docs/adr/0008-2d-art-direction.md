# 0008. 2D top-down flat vector art made by the team

**Status:** Accepted, M0 (Dec 2026). Details open until gate G2.

## Context

The team has no artist. A game that looks unfinished hurts wishlists and reviews (risk register: High/High).

## Decision

2D, top-down, flat vector shapes with one ink outline, drawn in code or in a vector editor. Characters are limbless and assembled from code-varied parts (body, skin, hair, hair colour, accessory), shirt colour by role, sliding with a small bob instead of frame animation. Personality moves into writing. Details are in the [style guide](../style-guide.md).

AI-generated images are allowed only for placeholders and style exploration, never in shipped builds. Paid freelance work only for store art and the logo.

## Consequences

- Programmers and the designer can produce every asset at a consistent quality.
- The M0 style test (office room, rack row, five staff) is version 0. Gate G2 closes when people outside the team say it looks finished; if not, a second variant is tried in the first two weeks of M1.
- GDD features that assumed 3D become 2D equivalents: wall toggles, a top-down camera, furniture defined by shape and colour.
