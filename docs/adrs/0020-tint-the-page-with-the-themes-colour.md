# 0020. Tint the page with the theme's colour

- **Status:** Accepted
- **Date:** 2026-11-30
- **Supersedes:** [0019](0019-colour-the-sidebar-and-title-bars-only.md)

## Context

[ADR-0019](0019-colour-the-sidebar-and-title-bars-only.md) kept a gradient theme's colour to the sidebar and title bars, with the main area off-white or off-black and only a hint of the hue. Seen on a phone, the near-neutral page looked cut off from its coloured frame, as if from another theme.

## Decision

- **A theme belongs to a device**, kept in its local storage and put back before the first paint. Nothing about it syncs.
- **Three kinds of theme:** Black, White, and gradients of two hues, each light or dark: six ready-made pastels, or your own two.
- **A gradient colours the sidebar and the title bars**, fixed to the window so it runs on unbroken across them.
- **The main area is a very light tint of the theme's colour**, or a very dark one on a dark theme, taking its hue from the gradient where the main area sits (70% of the way from the first hue to the second, the short way round), with cards and lines a shade deeper, so the page and its frame read as one.
- **Every colour is worked out from the two hues** by pure, tested rules holding lightness and colourfulness to ranges, so text reads on the gradient, the page and every surface, for every ready-made theme and a sweep of picked ones.
- The window around the app follows: Android's bar icons, and the Mac's window look and background.

## Alternatives considered

- **Off-white or off-black** (ADR-0019) — calm, but looked like a different theme from its frame.
- **The gradient behind everything** ([ADR-0018](0018-theme-each-device-from-two-colours.md)) — busy behind lists and notes.

## Consequences

- Cards are tinted too, so a card's own picture (a link's, or a photo) stands out against the page as it does in White.
