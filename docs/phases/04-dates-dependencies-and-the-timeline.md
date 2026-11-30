# Phase 04. Dates, dependencies and the timeline

- **Status:** In progress
- **Started:** 2026-11-30
- **Finished:** —

## Goal

Make Regroup a planner rather than a list: items and projects get dates, items can wait on other items, and a timeline shows a project's items, and a space's projects, as bars with the dependencies between them, so you can see what has to happen when and what's in the way.

It comes now because the app is shared and live (phase 03), and dates and dependencies are the biggest part of the original plan still missing.

## Scope

**In**, in the order it's built:

1. **Dates:** an item's start date and due date, and whether it's a milestone (a single day, shown as a diamond); a project's start and target dates. All plain `YYYY-MM-DD` strings, as the design says, so a date never moves across a time zone. They're new synced fields, set in the item panel and the project's top bar with a date picker, and shown in the list: an item's due date in its row, in red once it's past and the item isn't done or cancelled.
2. **The scheduling rules in core**, pure and table-tested: reading and comparing dates, adding days; whether an item is **blocked** (any item it depends on isn't done or cancelled, worked out, never set); **cycles** (a dependency that would make a loop is refused when it's made, and any loop that arrives through sync is flagged); **conflicts** (an item that starts before something it depends on is due); and **shifting dependants** (moving everything that depends on an item later by as many days as needed, with what depends on them in turn).
3. **Dependencies between items**, finish to start only: a link table (`item_dependency`), so two people adding links offline both keep theirs. In the panel, "Blocked by" and "Blocking" lists, with a searchable picker to add one from the same space. Blocked items show it in their row.
4. **The project timeline:** a project's items as bars from start to due date, milestones as diamonds, today marked, zoom between weeks, months and quarters. Dragging a bar moves it, and dragging an end changes its start or due date, saved once on dropping. An **Unscheduled** list beside it holds the items without dates, to drag onto the timeline. Our own, since Kibo UI's Gantt didn't fit (decided 2026-11-30, [ADR-0008](../adrs/0008-build-our-own-timeline.md)).
5. **Dependency arrows and conflicts:** an arrow from each item to what depends on it, drawn in our own SVG over the timeline; an arrow and both bars in red when an item starts before what it depends on is due, with **Shift dependants**, which moves them all later in one batch of changes. Nothing moves by itself.
6. **The space timeline:** the space's projects as bars from start to target date, with dependencies between projects (`project_dependency`) drawn and checked the same way.
7. **On a phone:** the timeline scrolls sideways and zooms; a bar moves by pressing and holding, as dragging does elsewhere. Dates are also set in the panel, which may be easier on a small screen.
8. **Everyday words** (added 2026-11-30): the app is for people organising their lives, so what it shows moves from engineering words to everyday ones, from a glossary ([docs/words.md](../words.md)): tasks and steps, Someday · To do · Doing · Done, Waiting on and Holding up, Bin, Inbox and the rest. Cancelled is dropped as a status ([ADR-0009](../adrs/0009-drop-the-cancelled-status.md)). Before the space timeline, so it's built with the new words.
9. **Carried from phase 03:** trying every keyboard shortcut on macOS itself, and checking the Cloudflare dashboard shows usage well inside the free limits after some real use. Both checked by the human on 2026-11-30.

**Out:**

- Other kinds of dependency (start to start, finish to finish), lags between items, and working days or holidays: dates are calendar days.
- Scheduling for you: dependants never move unless you choose Shift dependants, and there's no critical path or levelling.
- Assigning items or projects to people, and project leads.
- Times of day, reminders and notifications, and recurring items.
- Documents per project or item, files and comments: later phases.
- Windows.

## Acceptance criteria

- [ ] `bun run check` passes, with table-driven tests for the dates, blocked items, cycles, conflicts and shifting dependants.
- [ ] An item's start and due dates, and a project's start and target dates, are set and cleared in the app, sync to the other device, and show the same day on both whatever their time zones.
- [x] An item due in the past that isn't done or cancelled shows its date in red in its row.
- [x] An item can be made to depend on another; it shows as blocked until that one is done or cancelled. A dependency that would make a loop is refused, and one made by two devices offline is flagged on both.
- [x] The project timeline shows the project's items as bars and milestones, with arrows for their dependencies; dragging a bar or its ends changes its dates, saved once on dropping, and syncs.
- [x] An item without dates can be dragged from Unscheduled onto the timeline.
- [x] An item that starts before something it depends on is due is shown in red, and Shift dependants moves it and everything after it so nothing conflicts, as one set of changes that syncs.
- [x] The space timeline shows the space's projects as bars, with their dependencies and conflicts the same way.
- [ ] On a phone, the timeline scrolls and zooms, and a bar can be moved by pressing and holding.
- [x] Every keyboard shortcut works on macOS itself (checked by the human, 2026-11-30).
- [x] The Cloudflare dashboard shows usage well inside the free limits (checked by the human, 2026-11-30; to look again at the end of the phase).

## Risks and open questions

- **Kibo UI's Gantt** is meant for React 18 and shadcn, and isn't confirmed on React 19 and Tailwind 4. Its dependency list (`shadcn view @kibo-ui/gantt`) and a quick trial come first; if it doesn't fit, or brings heavy dependencies, the timeline is our own, which the plan's own SVG arrows half need anyway.
- **New synced fields change the schema** (a new schema version and migration on the device). The Worker must be deployed before any device sends the new fields, and devices on the old version must skip them, which the store already does for fields it doesn't know.
- **Dragging on a timeline on a phone** may fight sideways scrolling; pressing and holding to drag is the plan, as in the list.
- **A dependency on an item in another project:** allowed (it's useful for life projects that touch each other). Decided 2026-11-30: the project timeline draws arrows only between its own items; a link to another project's item shows in the item's panel, and still counts for blocked items, conflicts and Shift dependants.
- **Should a project's dates follow its items** (from the earliest start to the latest due date) rather than be set by hand? The design says set by hand, with the space timeline showing those; worth a look once items have dates.

## Outcome

Filled in when the phase ends.
