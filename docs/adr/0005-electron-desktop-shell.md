# 0005. Electron as the desktop shell

**Status:** Accepted, M0 (Dec 2026)

## Context

Steam players expect a desktop app. We want rendering and math to behave the same on Windows, macOS and Linux.

## Decision

Electron, which bundles one Chromium everywhere. Tauri was rejected because it uses each system's own web view, which varies too much (Linux especially).

- The built client is copied into `packages/desktop/renderer` and served from an `app://` protocol, because module workers do not load from `file://`.
- The renderer is sandboxed with context isolation. A preload script exposes only `scalingLawDesktop.saves.read/write`, limited to `*.slsave` names in the user-data `saves` folder.
- electron-builder packages a zip per platform. CI builds Windows on every push.
- steamworks.js joins in M2 together with Steam overlay and Steam Deck tests (risk register).

## Consequences

- Large download (about 100 MB) and higher memory use than a native app; accepted (risk register: Low impact).
- The web build and the desktop build are the same client; desktop-only features check for `window.scalingLawDesktop`.
- Builds are unsigned until we have certificates; Windows SmartScreen will warn testers.
