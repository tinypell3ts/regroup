# Phase 13. Areas

- **Status:** Done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

## Goal

Things you keep up with and never finish, such as everyday life, the kids and the home, become **areas**, beside **projects**, which have a finish line. An area holds tasks and notes the same way a project does, but it has no status, no finish-by date and no timeline. So it never looks unfinished, and it never becomes something to mark Done.

This phase comes now for two reasons. Most daily use is life admin, which fits badly into a project's status and dates. And while there's little data, choosing how a space starts is cheap: phase 12 just gave every space a First project.

## Scope

**In**, in the order it's built:

1. **The kind, in core** ([ADR-0026](../adrs/0026-keep-areas-and-projects-in-one-table.md), written with this step). A project gets a new synced field, `kind`, which is `area` or `project`. A missing or unknown value reads as a project, so every row from before is a project. Areas stay in the `project` table, which gives three benefits:
   - switching between the kinds is one change to one field
   - tasks, notes and sections need nothing new
   - an older version skips the field it doesn't know and shows an area as an ordinary project

   Turning a project into an area keeps its status, dates and links and only hides them, so they come back if it's turned into a project again. Table-driven tests cover reading the kind and switching back and forth.
2. **The sidebar:** **Areas** above **Projects**, each group in its own order, dragged within it. A group with nothing in it hides its heading. New area and New project are in their headings, and in ⌘K.
3. **An area's page:** its photo, title, description and Tasks and Notes tabs, as a project's page has, but:
   - no status, start, finish-by or waiting-on pills
   - no Timeline view, so V does nothing there
   - no place on the space timeline, and no arrows to or from it there

   Its tasks keep everything they have (dates, labels, steps, waiting on) and still show on Me.
4. **Switching:** **Turn into an area** and **Turn into a project**, in the right-click menu and in ⌘K.
5. **Everywhere else lists both, areas first:** the pickers (moving a task or note, Me's New task, the share menu), Search, and the Bin, which says "area" for an area.
6. **New spaces start with an area called Everyday.** It's made the same way as First project, with the same id, so two devices still make one. The last-one rule counts areas and projects together: "A space needs at least one area or project." Existing spaces keep their First project, which you can turn into an area by hand.
7. **The words:** Area, Areas, New area, Turn into an area, Turn into a project, Everyday, "Untitled area", "Deleted area" and the new last-one message go into the glossary first. First project comes out of it.

**Out:**

- **Areas holding projects:** they stay side by side, so there's one less level to navigate. If you ever want "which projects are part of Family?", that can be a link later rather than another level.
- **A calendar for an area:** dropped. What's on does the day's job without one (phase 15).
- **Who's doing a task, and What's on:** these are phases 14 and 15.
- **Turning existing First projects into areas automatically:** with so little data, it's quicker by hand.

## Acceptance criteria

- [x] `bun run check` passes, with table-driven tests for reading the kind (missing, unknown, area, project), for switching keeping status, dates and links, for Everyday's id and kind, and for the last-one rule across both kinds. The smoke script and `sync-e2e` still pass.
- [x] The sidebar shows Areas above Projects. Each group reorders by dragging, and an empty group hides its heading.
- [x] An area's page has no status, dates, waiting-on pills or Timeline view, and the space timeline leaves areas out. Its tasks with due dates still show on Me.
- [x] Turning a project with a status and dates into an area and back brings both back, on the Mac and the phone, and the switch shows on the other device.
- [x] A new space starts with Everyday, an area, on one device or two at once, without a second copy. The last area or project can't be deleted.
- [x] The pickers, Search and the Bin show areas first, and say area where they say project.
- [x] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **An older version on another device** shows an area as a project and can set its status. That's harmless: the status stays hidden until it's a project again. Both apps should still be updated together.
- **Links between projects** that an area keeps while hidden mustn't move dates or show conflicts on the space timeline. The schedule ignores areas.
- **Switching on one device while another edits** merges field by field, as any edit does.

## Outcome

Built as planned in core, the store and the app ([ADR-0026](../adrs/0026-keep-areas-and-projects-in-one-table.md)): an area is a project with `kind` set to `area`, schema version 9. The sidebar shows Areas above Projects; an area's page has no status, dates, waiting on or timeline, and the space timeline and its scheduling leave areas out. Turn into an area or a project is in the right-click menu, the page's ⋯ menu and ⌘K, and keeps status, dates and links stored. New spaces start with the area Everyday.

All criteria passed: checked by `bun run check`, the smoke script and `sync-e2e`, and tested by the human on the Mac and the phone. One change from the plan: the Areas heading always shows, even with no areas, so its + can be reached; Projects hides when empty as planned.

What was learnt: a device running a build from before areas skipped the `kind` change, but still moved its place in the log past it, so once updated it never picked the change up. That led to reading the whole log again after an update ([ADR-0029](../adrs/0029-read-the-whole-log-again-after-an-update.md)).
