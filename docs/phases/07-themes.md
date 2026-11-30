# Phase 07. Themes

- **Status:** Done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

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

- [x] `bun run check` passes, with tests showing text and secondary text stay readable (at least 4.5:1 and 3:1) on every surface, for every ready-made theme in light and dark and a sweep of picked colours.
- [x] Picking Black, White, a ready-made gradient (light and dark) or your own two colours changes the whole app at once, on the Mac and an Android phone. (Android checked on the emulator.)
- [x] A device keeps its theme after restarting, with no flash of another one; each device keeps its own.
- [x] Every screen reads well in White and in a light and a dark gradient: the sidebar, lists, the timeline, notes and cards, panels, dialogs, menus, Search and the sign-in screen, checked on the Mac and Android. (The sign-in screen wasn't looked at; closed at the human's word.)
- [x] Android's status and navigation bar icons can be read on every theme. (Checked on the emulator.)
- [x] Theme can be reached from the account menu and Search, and used by keyboard and by touch.

## Risks and open questions

- **The light colours have never been used**, so some screens may have slipped into assuming dark; each screen is checked in White first.
- **Picking colours on a phone:** a colour input may not work in Android's web view; our own hue picker may be needed.
- **Android's bar icons** are set from the Kotlin side when the app starts; changing them as the theme changes needs a small bridge.
- **The Mac's window behind the title bar** may show a strip of the old colour while resizing; to check.

## Outcome

**Each device now has its own look:** Black, White, or a gradient of two hues, light or dark, from six ready-made pastels or your own two colours, picked in a Theme picker that changes the app as you go. The gradient colours the sidebar and title bars, and the page takes a very light or very dark tint of the same colour, so frame and page read as one. Closed at the human's word after checking on the Mac in Regroup Dev; Android was checked on the emulator, not a real phone, and the sign-in screen wasn't looked at in each theme.

**Built:**

- **Black and White**, the light colours there since the start finally used, every screen checked in White; each device's theme kept in local storage and put back before the first paint by a small script in the page's head.
- **Gradients from two hues**, every colour worked out in OKLCH with lightness held to ranges, and tests that check text contrast on every surface for every ready-made theme and a sweep of hue pairs.
- **The Theme picker**: swatches, Light or Dark, and two hue sliders, from the account menu and Search; each theme by name in Search too.
- **The window around the app**: Android's status and navigation bar icons, through a small bridge, and the Mac's window look and background.

**Learnt:**

- **Where the colour goes mattered more than which colour.** A gradient behind everything was busy; an off-white page looked like another theme; a tint of the same colour, taken from where the page sits on the gradient, joined them up.
- **OKLCH makes readable colours a rule rather than a check by eye:** holding lightness to a range keeps any hue as readable as any other.
- **The content security policy blocks inline scripts**, so the theme's first-paint script is its own file.
- **Range inputs work by mouse, finger and keyboard everywhere**, where a colour input may not in Android's web view.

**Changed from the plan:** where the gradient shows changed twice, at the human's request: first to the sidebar and title bars only, then with the page tinted to match ([ADR-0019](../adrs/0019-colour-the-sidebar-and-title-bars-only.md), [ADR-0020](../adrs/0020-tint-the-page-with-the-themes-colour.md)).

**Left for later:** a real phone and the sign-in screen checked in each theme; following the system's light or dark setting; a theme per space, or synced; pictures or grain behind the window.

**ADRs:** [0018](../adrs/0018-theme-each-device-from-two-colours.md) (themes per device, from two colours; superseded), [0019](../adrs/0019-colour-the-sidebar-and-title-bars-only.md) (the sidebar and title bars only; superseded), [0020](../adrs/0020-tint-the-page-with-the-themes-colour.md) (the page tinted with the theme's colour).
