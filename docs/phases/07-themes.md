# Phase 07. Themes

- **Status:** In progress
- **Started:** 2026-11-30
- **Finished:** —

## Goal

Let each device have its own look: **Black**, **White**, or a soft **gradient**, ready-made pastels or two colours of your own, each light or dark, washing the whole window the way Arc and Zen do, while every screen stays readable ([ADR-0018](../adrs/0018-theme-each-device-from-two-colours.md)).

It comes now because the app is used every day on the Mac and a phone, and a planner for your life should feel like yours.

## Scope

**In**, in the order it's built:

1. **Black and White:** the light colours, already in `index.css`, made complete and checked on every screen (sidebar, lists, timeline, notes and their cards, panels, dialogs, menus, Search, the sign-in screen); a device's theme kept in its local storage and applied before the first paint, so it never flashes.
2. **Gradients** (where they show changed during the phase: the sidebar and title bars, on a page tinted very light or very dark with the theme's colour, [ADR-0020](../adrs/0020-tint-the-page-with-the-themes-colour.md)): the rules that make a theme's colours from two picked colours and light or dark, pure and tested (readable text on every surface, for every ready-made theme and a sweep of picked ones); around six ready-made pastels, each with a dark version; the window's background and sidebar washed in the gradient, with calm surfaces on top.
3. **Choosing a theme:** **Theme** in the account menu and in Search: Black, White and the ready-made gradients to tap, each shown as a swatch; **Your own**, picking two colours and light or dark; the app changing as you pick. By keyboard and touch.
4. **The window around it:** Android's status and navigation bar icons dark on light themes and light on dark ones; the Mac's window and title bar following.
5. **The words:** Theme, Black, White, Your own, Light, Dark and the ready-made themes' names, in the glossary first.

**Out:**

- **A theme per space, or synced** between your devices: each device keeps its own ([ADR-0018](../adrs/0018-theme-each-device-from-two-colours.md)).
- **Following the system's light or dark setting** automatically.
- **Pictures, grain or patterns** behind the window, and changing the accent colour on its own.

## Acceptance criteria

- [ ] `bun run check` passes, with tests showing text and secondary text stay readable (at least 4.5:1 and 3:1) on every surface, for every ready-made theme in light and dark and a sweep of picked colours.
- [ ] Picking Black, White, a ready-made gradient (light and dark) or your own two colours changes the whole app at once, on the Mac and an Android phone.
- [ ] A device keeps its theme after restarting, with no flash of another one; each device keeps its own.
- [ ] Every screen reads well in White and in a light and a dark gradient: the sidebar, lists, the timeline, notes and cards, panels, dialogs, menus, Search and the sign-in screen, checked on the Mac and Android.
- [ ] Android's status and navigation bar icons can be read on every theme.
- [ ] Theme can be reached from the account menu and Search, and used by keyboard and by touch.

## Risks and open questions

- **The light colours have never been used**, so some screens may have slipped into assuming dark; each screen is checked in White first.
- **Picking colours on a phone:** a colour input may not work in Android's web view; our own hue picker may be needed.
- **Android's bar icons** are set from the Kotlin side when the app starts; changing them as the theme changes needs a small bridge.
- **The Mac's window behind the title bar** may show a strip of the old colour while resizing; to check.

## Outcome

Filled in when the phase ends.
