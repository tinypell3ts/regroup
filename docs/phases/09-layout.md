# Phase 09. Layout, after Linear

- **Status:** Done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

## Goal

Give Regroup's screens one clear shape, like Linear's: a **project's page** as its front page (a photo, a large title, its description, its properties as pills, then Tasks and Notes), **tasks and notes opening full screen** in the main area with their properties down the side, and **comments that look like Linear's**, with each person's initials in a coloured circle.

It comes now because every part is built (tasks, dates, notes, files, comments, themes), each added where there was room, and the app now needs to read as one thing.

## Scope

**In**, in the order it's built:

1. **Projects' photos and descriptions in the store** ([ADR-0023](../adrs/0023-give-projects-a-photo-and-a-description.md)): `image_hash` and `image_preview_hash` on projects, as schema version 8, deployed to the Worker first; a description per project, a Yjs document like a task's; projects' photos counted as wanted by the tidy-up.
2. **A project's page:** its photo (or its first letter on a colour), large title and description at the top; its properties as Linear-style pills (status, Start → Finish by, Waiting on and Holding up); then **Tasks** and **Notes** as pill buttons, with the list or timeline under Tasks. Adding, changing and removing the photo, by picking or dragging it in.
3. **A task full screen:** opening a task fills the main area, with **breadcrumbs** in its top bar saying where it is, each a link back (the project, or the Inbox, then the task; for a step, its task too); the title, description, reactions, steps, notes and comments down the middle; its properties (status, priority, dates, key date, project, labels, waiting on) down the right. On a phone the properties sit under the title. (Built with waiting on and holding up down the middle, beside the task's notes, where their lists have room; the right keeps the short properties.)
4. **A note full screen**, the same way, its breadcrumbs the project (or the Inbox), then its section if it has one, then the note: title, words, files and comments in the middle; project, section, link and tasks down the right. (Built with its tasks down the middle, like a task's notes.)
5. **Comments like Linear's:** each a card with the writer's initials in a circle of their own colour, their name and when; your own with Edit and Delete in a menu; a reply box at the bottom, "Leave a comment…", with a send arrow.
6. **Getting around:** Back, Escape and the top bar return to the page you came from, where you were on it; ⌘K, the keyboard shortcuts and Android's Back keep working; the side panel goes.
7. **The words:** anything new, in the glossary first.

**Out:**

- **Profile photos** for people: initials for now.
- **An emoji or icon** for a project instead of a photo.
- **Members, leads and priority on projects**, which Linear has: Regroup's projects don't have them.
- **New features:** this phase moves and restyles what's there, plus the project's photo and description.

## Acceptance criteria

- [x] `bun run check` passes, with tests for projects' photos and descriptions in the store and photos counted as wanted files; the smoke script still passes.
- [x] A project's page shows its photo (or letter), large title, description, properties as pills and the Tasks and Notes buttons, on the Mac and a phone.
- [x] A project's photo added on one device shows on the other, and offline once synced; its description is written and synced like a task's.
- [x] Opening a task or a note fills the main area with its properties beside it (under its title on a phone); its breadcrumbs lead back to its project (and section, or parent task), and Back and Escape return to where you were.
- [x] Comments show each person's initials in their own colour, name and time, with a reply box like Linear's.
- [x] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **Losing the side panel** changes how the app is used on the Mac: today a task opens beside the list; full screen means going back to the list each time. To try, and keep the list's scroll and selection when coming back.
- **A wide middle column** on a big Mac window: text wants a readable width, with the properties at the side.
- **The timeline under Tasks** needs the full width of the main area, as now.
- **Colours for people's initials** have to read in every theme.

## Outcome

**Regroup now reads as one app, shaped like Linear's.** A project opens on its own page (a photo or its letter, a large title, a description, its properties as pills, then Tasks and Notes); tasks and notes open full screen with breadcrumbs back; comments are cards with each person's initials in their own colour. All six criteria pass, tested by the human on the Mac and an Android phone against the deployed Worker, after a fix found in that testing.

**Built:**

- **Projects' photos and descriptions** (schema version 8, deployed first): a photo kept and synced like a note's, counted as wanted by the tidy-up, and a description written like a task's.
- **The project page**, its photo picked or dragged in, its letter on a colour its id always gets.
- **Tasks and notes full screen**, on one shared layout: breadcrumbs, the title, properties on the right (under the title on a phone), the rest down the middle; the side panel and the phone's sheet are gone.
- **Comments like Linear's**: cards, initials in a coloured circle, Edit and Delete in a menu, "Leave a comment…" with a send arrow.
- **Getting around**: a trail of what was opened from what, so Escape and Back step back one at a time, to the page as it was left, scrolled and with the focus on what was opened; shortcuts for the page close what's open first.

**Learnt:**

- **Full screen needs a way back:** with no panel beside the list, a task opened from a note replaced it, so the app keeps a trail rather than one open thing.
- **Keeping the page mounted behind** keeps its tabs, list and timeline as they were, but means its keyboard commands must close what's in front first.
- **Newer Android web views return a promise from `scrollTo`.** An effect written as `useLayoutEffect(scrollToToday)` handed that promise to React as its clean-up, which threw on the next project switch and blanked the screen. The emulator's older web view hid it; a release build with web debugging switched on for a moment found it on the phone.
- **Container queries** let one layout put the properties beside or under the title by the space it has, whatever the window.

**Changed from the plan:** Waiting on and Holding up, and a note's tasks, sit down the middle rather than at the side, where their lists have room.

**Left for later:** people's own photos and names (initials and the start of an email for now); an emoji or icon for a project; scrolling a section to the top when the page is too short to.

**ADRs:** [0023](../adrs/0023-give-projects-a-photo-and-a-description.md) (projects' photos and descriptions).
