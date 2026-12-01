# Phase 12. Retire the Inbox

- **Status:** Done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

## Goal

Every task and note belongs to a project, and the Inbox goes. It was a second place for things that confused more than it helped: tasks and notes ended up there by default and were forgotten, beside projects that hold everything else.

It comes now because Me's New task already leaves the Inbox out, and the share menu is the last place that saves there by default, while it's early enough that what's in it can simply go.

## Scope

**In**, in the order it's built:

1. **The rule, in core** ([ADR-0025](../adrs/0025-put-every-task-and-note-in-a-project.md), written with this step): a task or note in no project goes to the Bin; a space with no projects gets one, **First project**, made by whichever device notices first once it has caught up with the server, with an id worked out from the space's own, so two devices doing it at once make the same project; restoring something from the Bin that has no project puts it in the space's first project. `project_id` stays nullable in the schema, so nothing about syncing changes and older versions keep working. Table-driven tests for each.
2. **What's in the Inbox now goes to the Bin**, on each device as it opens a space, which also catches anything an older version puts there later. It stays in the Bin for 30 days, as anything deleted does.
3. **Every space has a project:** a space opened with none, a new one or one emptied, gets First project once sync has caught up. The last project in a space can't be deleted: Delete project says why instead.
4. **The Inbox leaves the screens:** from the sidebar and Search, the project pickers (moving a task or note, Me's New task, the share menu), the breadcrumbs, and the labels saying where a task or note is. Its page goes, and the commands that opened it.
5. **The share menu starts on the last project used**, the one Me's New task remembers too (moved into one shared place first), else the first.
6. **The words:** Inbox out of the glossary; First project and "A space needs at least one project" in.

**Out:**

- **Dropping `project_id`'s null from the schema:** it would be a breaking change for older devices for no gain to anyone using the app; the rule keeps nothing there.
- **Moving what's in the Inbox into projects:** agreed with the human that it's early enough to let it go to the Bin, where it can still be restored for 30 days.
- **Choosing First project's name** when a space is made: it can be renamed like any project.

## Acceptance criteria

- [x] `bun run check` passes, with table-driven tests for First project's id, binning what has no project, restoring it into a project, and refusing to delete the last project; the smoke script and `sync-e2e` still pass.
- [ ] After updating, tasks and notes that were in the Inbox are in the Bin, on the Mac and the phone, and nothing says Inbox anywhere.
- [ ] Restoring one of them from the Bin puts it in the space's first project.
- [x] A new space starts with First project, on one device or on two at once, without a second copy; the last project can't be deleted.
- [ ] Sharing a link or photo to Regroup on the phone starts on the last project used, and saves the note there.
- [ ] Moving a task or note offers only projects; Search, the sidebar and the breadcrumbs never offer the Inbox.
- [ ] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **An older version on another device** can still put a task or note in no project until it's updated; the new version bins it when it next opens the space. Both apps should be updated together.
- **First project made before sync has caught up** would add a project to a space that already has some; it waits until the device has heard everything the server has.
- **Deleting a project** with tasks and notes in it still deletes them with it, as now.

## Outcome

**Every task and note is in a project now, and the Inbox is gone.** Anything in no project goes to the Bin, from which it comes back in the space's first project; a space with no projects gets First project; and the share menu starts on the project last added to on the device.

**Criteria:** the check (861 tests), the smoke script and `sync-e2e` pass, including two simulated devices opening a new space at once and making one First project. The human closed the phase before trying it on the Mac and the phone, so the other criteria (the old Inbox in the Bin, restoring, the share menu, the pickers and Search, and the themes) are left unticked here, to be tried with phases 13 to 15.

**Built:**

- **The rule, in core:** binning what's in no project, restoring it into the first project, First project's id worked out from the space's, and refusing to delete the last project, each with table-driven tests.
- **On each device, once it's caught up:** what's in no project goes to the Bin, and a space with none gets First project.
- **The Inbox off the screens:** its page, its place in the sidebar and Search, the pickers, and the labels saying something was in it.
- **The project last added to** moved into one place on the device, shared by Me's New task and the share menu.

**Changed from the plan:** Delete project is greyed out on a space's last project, saying why, rather than saying it after you've tried.

**Left for later:** First project becomes an area called Everyday in phase 13.

**ADRs:** [0025](../adrs/0025-put-every-task-and-note-in-a-project.md) (every task and note in a project).
