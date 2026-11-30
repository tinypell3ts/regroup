# Phase 08. Comments and reactions

- **Status:** In progress
- **Started:** 2026-11-30
- **Finished:** —

## Goal

Let the people sharing a space talk about what's in it: **comments** on tasks and notes ("Shall we book this one?" on a venue), **reactions** on tasks, notes and comments, and a mark on whatever has comments you haven't seen. Only a comment's writer can change it ([ADR-0021](../adrs/0021-let-only-a-comments-writer-change-it.md)). And deleting files finally frees their space, with the Bin keeping things for 30 days ([ADR-0022](../adrs/0022-keep-the-bin-for-30-days.md)).

It comes now because a plan shared by two people needs somewhere to discuss it, and spaces need to stop only ever filling up before they near 2 GB.

## Scope

**In**, in the order it's built:

1. **Comments and reactions in the store:** synced `comment` (on a task or a note, its words) and `reaction` (on a task, note or comment, one of six emoji) tables, as schema version 7, deployed to the Worker first; a comment's writer and time from its changes; deleted with what they're on, and back with it.
2. **Only the writer:** the Worker remembers who made each comment and reaction and refuses anyone else's change to it, by a pure, tested rule in core's judge; checked by the smoke script.
3. **Comments on screen:** a task's and a note's panel list their comments, oldest first, each with who wrote it and when, links clickable; a box to write one (Enter sends, Shift+Enter a new line); your own can be edited and deleted.
4. **Reactions:** 👍 ❤️ 😂 🎉 👀 🙏 on tasks, notes and comments, each showing how many and whether one's yours; tapping adds or takes back yours.
5. **What's new:** a task's row and a note's card show a mark while it has comments you haven't seen on this device, cleared when you open it.
6. **The Bin for 30 days, and clearing files:** the Bin lists only the last 30 days and says so; the Worker's daily tidy-up clears files nothing in the space wants any more from R2, and they stop counting towards 2 GB; checked against a running Worker.
7. **The words:** Comment, Comments, Write a comment, Edit, Delete, Reactions, "Kept for 30 days", in the glossary first.

**Out:**

- **@mentions and notifications** (push or email): the mark on what's new is enough to start with.
- **Comments on projects**, sections or files.
- **Threads** (replies to a comment) and formatting beyond links.
- **Any emoji:** six to tap.

## Acceptance criteria

- [ ] `bun run check` passes, with tests for comments and reactions in the store, the writer-only rule, the 30-day Bin and which files are still wanted; the smoke script checks the Worker refuses a change to someone else's comment.
- [ ] A comment written on a task or note on one device shows on the other with who wrote it and when; its writer can edit and delete it, and nobody else can, even by sending the change themselves.
- [ ] Reactions on tasks, notes and comments show on both devices, with counts, and each person can take back only their own.
- [ ] A task or note with comments you haven't seen shows a mark until you open it, on each device separately.
- [ ] Something deleted more than 30 days ago no longer shows in the Bin; a file nothing in its space wants any more is cleared from R2 by the tidy-up, and the space's usage goes down.
- [ ] Comments and reactions work on the Mac and an Android phone, by keyboard and by touch, and read well in every theme.

## Risks and open questions

- **Who made a row** isn't something the Worker tracks today; it learns it from each comment's first change, and a comment made offline arrives with it.
- **Asking every space which files it still wants** each day means waking every space's Durable Object once a day; fine for a handful of spaces, to watch as there are more.
- **Comments in the Bin:** a deleted comment just goes, rather than to the Bin, as it's small and only its writer's; to confirm.

## Outcome

Filled in when the phase ends.
