# Phase 09. Layout, after Linear

- **Status:** In progress
- **Started:** 2026-11-30
- **Finished:** —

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

- [ ] `bun run check` passes, with tests for projects' photos and descriptions in the store and photos counted as wanted files; the smoke script still passes.
- [ ] A project's page shows its photo (or letter), large title, description, properties as pills and the Tasks and Notes buttons, on the Mac and a phone.
- [ ] A project's photo added on one device shows on the other, and offline once synced; its description is written and synced like a task's.
- [ ] Opening a task or a note fills the main area with its properties beside it (under its title on a phone); its breadcrumbs lead back to its project (and section, or parent task), and Back and Escape return to where you were.
- [ ] Comments show each person's initials in their own colour, name and time, with a reply box like Linear's.
- [ ] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **Losing the side panel** changes how the app is used on the Mac: today a task opens beside the list; full screen means going back to the list each time. To try, and keep the list's scroll and selection when coming back.
- **A wide middle column** on a big Mac window: text wants a readable width, with the properties at the side.
- **The timeline under Tasks** needs the full width of the main area, as now.
- **Colours for people's initials** have to read in every theme.

## Outcome

Filled in when the phase ends.
