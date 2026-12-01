# Phase 14. Who's doing it

- **Status:** Done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

## Goal

In a shared space, each task can be given to one person, or left with nobody, which means anyone in the space can do it. In a space with only you in it, none of this shows: there's nobody else to give a task to.

It comes before What's on because What's on's Everyone / Just me means nothing until a task has someone doing it.

## Scope

**In**, in the order it's built:

1. **The field, in core** ([ADR-0027](../adrs/0027-give-each-task-one-person-or-nobody.md), written with this step). A task gets a new synced field, `assignee_id`: one person's account id, or none. One person rather than several keeps it a single field that merges like any other, and easy to read on a row. Something you're both doing stays with nobody. A person who isn't in the space any more reads as nobody, and the field is left as it was in case they come back. Both rules are a pure function over the task and the space's members, with table-driven tests.
2. **Shown only in shared spaces:** everything below appears once the space has a second member and goes again if it's back to one. The rule uses the members the device already keeps, so it works offline. The data doesn't change either way.
3. **Choosing who's doing it:**
   - in the properties at the side of a task's page: **Who's doing it**, with Anyone, You, and each member by name and photo
   - **Give to…** in the task's right-click menu and in ⌘K
   - **A**, for the open task or the one selected with the arrow keys
   - Me's New task form, as a pill that starts on Anyone
4. **Seeing it:** the person's photo, or their initials, at the end of the task's row, in a project's list and on Me. A task with nobody shows nothing there, so a list doesn't fill with empty circles. Its page says Anyone.
5. **The words:** Who's doing it, Give to…, Anyone and You go into the glossary first.

**Out:**

- **Several people on one task:** agreed with the human to keep it to one or nobody.
- **Telling someone they've been given a task:** this needs somewhere for notifications to land, which could one day be an Inbox. "Inbox" is kept free for that, not for capture.
- **Someone for a step, or a lead for a project:** a step belongs to its task's person, and projects and areas belong to the space.
- **Showing only your tasks:** this comes with What's on's Everyone / Just me (phase 15).

## Acceptance criteria

- [x] `bun run check` passes, with table-driven tests for reading who's doing a task (a member, nobody, someone no longer in the space) and for when assignees show (one member, two, back to one). The smoke script and `sync-e2e` still pass.
- [x] In a space with only you, nothing anywhere mentions who's doing a task: no property, menu item, ⌘K entry, key, pill or photo.
- [x] Once a second person joins, a task can be given to either of you, or to Anyone, from its page, its menu, ⌘K and A. The person's photo shows on its row, on the Mac and the phone, and the change shows on the other device.
- [x] New task on Me offers Who's doing it in a shared space, starting on Anyone.
- [x] A task given to someone who then leaves the space reads as Anyone.
- [x] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **The members a device knows** can be out of date offline, so a newly joined person might not show until the device next hears from the server. That's the same as names and photos today.
- **The Worker doesn't check** that a task's person is in the space. The device reads anyone who isn't as Anyone, so a wrong id does no harm and needs no new check on the server.
- **Older versions** skip the new field. They show no one on any task and leave the field alone.

## Outcome

Built as planned ([ADR-0027](../adrs/0027-give-each-task-one-person-or-nobody.md)): `assignee_id` on a task, schema version 10, and the rules for reading and showing it in core (`assignee.ts`). In a shared space a task can be given to someone or Anyone from its page, its menu, ⌘K, A and New task, and their photo shows on its row; in a space with only you none of it shows.

All criteria passed: checked by `bun run check`, the smoke script and `sync-e2e`, and tested by the human on the Mac and the phone. A bug found in testing: Give to… sat inside the Project submenu by mistake and couldn't open, fixed in its own commit. On a phone the right-click menu is now reached by a press and hold let go without moving.
