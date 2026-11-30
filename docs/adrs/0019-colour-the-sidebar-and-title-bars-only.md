# 0019. Colour the sidebar and title bars only

- **Status:** Superseded by [0020](0020-tint-the-page-with-the-themes-colour.md)
- **Date:** 2026-11-30
- **Supersedes:** [0018](0018-theme-each-device-from-two-colours.md)

## Context

[ADR-0018](0018-theme-each-device-from-two-colours.md) gave each device a theme: Black, White, or a gradient of two hues, light or dark, washing the whole window, the main area included. Seen on a phone and the Mac, a gradient behind the lists and notes felt busy: the colour is best as a frame, with the work itself on a quiet page, as Arc keeps a web page's own colours inside its tinted frame.

## Decision

- **A theme belongs to a device**, kept in its local storage and put back before the first paint, as in ADR-0018. Nothing about it syncs.
- **Three kinds of theme:** Black, White, and gradients of two hues, each light or dark: six ready-made pastels, or your own two.
- **A gradient colours the sidebar and the title bars** (the main area's top bar and the panel's), fixed to the window so it runs on unbroken from one to the next. **The main area is off-white**, or **off-black** on a dark theme, with only a hint of the hue, and cards a touch deeper than it, as in White and Black.
- **Every colour is worked out from the two hues** by pure, tested rules that hold lightness and colourfulness to ranges, so text reads on the gradient, the page and every surface, for every ready-made theme and a sweep of picked ones (ADR-0018).
- The window around the app follows: Android's bar icons, and the Mac's window look and background.

## Alternatives considered

- **The whole window washed** (ADR-0018) — more colourful, but busy behind lists, notes and cards.
- **The sidebar only** — the title bar would then be a strip of off-white across the top of a coloured window, breaking the frame on the Mac.

## Consequences

- The gradient themes' page colours are near-neutral, so moving between a gradient and White or Black changes the frame more than the page.
- The title bars carry `data-title-bar`, which a gradient theme paints.
