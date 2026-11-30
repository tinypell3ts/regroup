# 0008. Build our own timeline

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The design named Kibo UI's Gantt for the timeline, with our own SVG layer for dependency arrows. Before building on it, phase 04 checked it against what the timeline needs (`shadcn view @kibo-ui/gantt`):

- It brings four libraries we don't have: `jotai` (a state-management library, which the conventions avoid without a real need), `@uidotdev/usehooks`, `lodash.throttle` and `@dnd-kit/modifiers`.
- Dragging uses a mouse sensor only, so bars can't be moved on a phone, which the phase requires.
- It has no milestones and no dependency arrows, and the arrows need the bars' exact positions, which it computes internally.
- It works on `Date` objects with local-time arithmetic, while our dates are plain calendar-day strings.

## Decision

The timeline is our own:

- **The layout is pure and tested in core** (`packages/core/src/timeline.ts`): the range of days shown, where each day and bar falls for a zoom level, the header's months and weeks, and what a drag does to a task's dates. Everything works on `YYYY-MM-DD` strings, like the rest of the dates.
- **The view is a React component** drawing rows and bars with Tailwind, positioned from that layout, with dragging from pointer events, so the same code works with a mouse and, by pressing and holding, with a finger.
- **Dependency arrows** are SVG over the same layout, so they line up with the bars by construction.

## Alternatives considered

- **Kibo UI's Gantt, adapted** — its code would live in the repo, but the changes (touch, milestones, string dates, exposing positions) would rewrite most of it, and we'd still carry its libraries.
- **A Gantt library** (Frappe Gantt, DHTMLX, SVAR) — heavier, styled their own way rather than with the theme, and some are paid for some uses.

## Consequences

- More code of our own to write, but none we don't need, and the layout rules get the same table-driven tests as the scheduling rules.
- The timeline can follow the app's conventions directly: the theme's colours, `data-tap` sizes, Android's Back, the keyboard.
- The architecture's mention of Kibo UI is replaced.
