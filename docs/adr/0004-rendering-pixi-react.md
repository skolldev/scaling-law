# 0004. PixiJS for the map, React for the interface

**Status:** Accepted, M0 (Dec 2026)

## Context

The map is a 2D top-down office and datacenter that will reach thousands of racks. Everything else is interface: planners, charts, tables, tooltips, localization and accessibility.

## Decision

- **PixiJS 8** draws the map on a WebGL canvas. Static geometry (floors, walls, furniture) is drawn once per map into one `Graphics`; characters and lights update per frame.
- **React 19** draws the interface as HTML over the canvas. A charting library joins in M1 for loss curves.
- The map gets frames from `SimClient`; React subscribes to the same frames.
- Characters smooth toward the latest sim position each render frame, so movement looks continuous at any tick rate.

## Consequences

- Accessibility, text layout and localization come from the browser for everything except the map.
- Two rendering models to keep in step; the shared palette and CSS tokens (style guide) keep them visually consistent.
- Performance work in M2 will move racks to batched sprites or instanced meshes; the scene keeps static and dynamic layers separate to allow that.
