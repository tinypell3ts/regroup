# 0018. Theme each device from two colours

- **Status:** Superseded by [0019](0019-colour-the-sidebar-and-title-bars-only.md)
- **Date:** 2026-11-30

## Context

Regroup is dark only, after Linear. People want it to feel their own, the way Arc and Zen wash a browser in a soft colour: some want white, some black, some a pastel. Any colour people pick has to leave every screen readable: lists, the timeline, notes, panels, menus and dialogs, on the Mac and a phone.

The app's colours are already tokens (`--canvas`, `--surface-1` to `3`, `--ink`, `--hairline` and so on in `index.css`), in a light set and a dark one, with every component drawing from them.

## Decision

- **A theme belongs to a device**, kept in its local storage, and read before the first paint so the old colours never flash. Nothing about it syncs.
- **Three kinds of theme:** **Black** (today's dark), **White** (the light set already there), and **gradients** made from **two colours**, each **light or dark**. A handful are ready-made pastels; people can also pick their own two.
- **A gradient washes the whole window softly**: the page's background and the sidebar carry it, while cards, lists, panels and menus are calm, mostly opaque surfaces on top, so text always sits on a steady colour.
- **Every colour is worked out from the two picked**, by pure, tested rules that hold lightness and colourfulness to ranges that keep text readable: a light gradient is always pale and its text dark, a dark one always deep and its text light. Picking any two colours can't make text hard to read; the tests check contrast for every ready-made theme and a sweep of picked ones.
- The Mac's title bar and Android's status and navigation bars follow the theme's lightness.

## Alternatives considered

- **A theme per space, synced** (Arc's way) — each space its own colour, but it means a synced field and agreeing on a look with everyone in the space; per device is simpler, and can grow into it.
- **Free colours for every token** — the most choice, but easy to make unreadable, and every screen to check by hand.
- **Colour on the sidebar only** — safer, but not the soft, whole-window feel wanted.

## Consequences

- The light tokens get used and checked on every screen for the first time.
- Nothing may use a raw colour; everything draws from the tokens (already a rule).
- A theme per space, or synced per person, can come later on top of the same rules.
