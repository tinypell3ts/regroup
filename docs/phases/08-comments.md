# Phase 08. Comments and reactions

- **Status:** Done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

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

- [x] `bun run check` passes, with tests for comments and reactions in the store, the writer-only rule, the 30-day Bin and which files are still wanted; the smoke script checks the Worker refuses a change to someone else's comment.
- [x] A comment written on a task or note on one device shows on the other with who wrote it and when; its writer can edit and delete it, and nobody else can, even by sending the change themselves.
- [x] Reactions on tasks, notes and comments show on both devices, with counts, and each person can take back only their own.
- [x] A task or note with comments you haven't seen shows a mark until you open it, on each device separately.
- [x] Something deleted more than 30 days ago no longer shows in the Bin; a file nothing in its space wants any more is cleared from R2 by the tidy-up, and the space's usage goes down.
- [x] Comments and reactions work on the Mac and an Android phone, by keyboard and by touch, and read well in every theme.

## Risks and open questions

- **Who made a row** isn't something the Worker tracks today; it learns it from each comment's first change, and a comment made offline arrives with it.
- **Asking every space which files it still wants** each day means waking every space's Durable Object once a day; fine for a handful of spaces, to watch as there are more.
- **Comments in the Bin:** a deleted comment just goes, rather than to the Bin, as it's small and only its writer's; to confirm.

## Outcome

**The people sharing a space can now talk about what's in it.** Tasks and notes have comments, with who wrote them and when; tasks, notes and comments have reactions; anything with comments you haven't seen is marked; and only a comment's writer can change it, enforced by the Worker. The Bin keeps things for 30 days, and the daily tidy-up clears files nothing wants, so a space's usage can go down. All six criteria pass, tried on the emulator and by the human on the Mac and an Android phone against the deployed Worker.

**Built:**

- **Comments and reactions in the store** (schema version 7, deployed first): `comment` on tasks and notes, `reaction` on tasks, notes and comments, one of six emoji, each person counting once.
- **Only the writer:** each space remembers who made each comment and reaction, and the judge refuses anyone else's change as not theirs; checked by the smoke script.
- **Who wrote it:** the Worker lists a space's members to its members, and each device keeps the list, so names show offline.
- **Comments on screen** in task and note panels, links clickable, Enter to send (Send on a phone), Edit and Delete on your own; **reactions** under a task's description, a note's words and each comment.
- **What's new:** a dot on a task's row or a note's card while someone else has commented since you last looked on that device, from a local table that never syncs.
- **The 30-day Bin and clearing files:** each space works out which files it still wants, and the tidy-up removes the rest from R2 once stored over 30 days, skipping any space with no history; checked by the smoke script.

**Learnt:**

- **The Worker already judged every change**, so "only the writer" was one more refusal beside "wrong user", plus a small table of who made what.
- **Local migrations and the synced schema version are separate**, so a local-only table (what you've seen) needs no new schema version or Worker deploy.
- **Shared-but-yours data needs names:** a comment has to say who wrote it, which meant listing a space's members for the first time.
- **Popovers stack their contents by default**; a row of emoji needed saying so.

**Changed from the plan:** listing a space's members was added (comments need names); a deleted comment just goes, rather than to the Bin, as the phase's open question suggested.

**Left for later:** @mentions and notifications; comments on projects; replies; display names rather than the start of an email; a full emoji picker.

**ADRs:** [0021](../adrs/0021-let-only-a-comments-writer-change-it.md) (only a comment's writer can change it), [0022](../adrs/0022-keep-the-bin-for-30-days.md) (the Bin keeps things for 30 days).
