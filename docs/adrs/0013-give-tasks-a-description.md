# 0013. Give tasks a description

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A task has a title and nothing to say more: no room for what "Book the venue" means (the budget, who to ask, what's been agreed). Linear, which Regroup is modelled on, gives every issue a description. Notes are getting words of their own, a TipTap document per note synced as Yjs, so the same machinery can give tasks words too.

## Decision

- **Every task has a description**: a TipTap document, synced as a Yjs document exactly as a note's words are, keyed by the task's id.
- It sits at the top of the task's panel, above the task's linked sections and notes.
- Steps (subtasks) are tasks, so they have one too.

## Alternatives considered

- **A plain text field on the task** — synced per field, so two people writing at once would lose one person's words, and no formatting.
- **Write the description as a linked note** — another thing to make and find for every task.
- **Later** — once notes have words, a description costs little more, and it's where people will expect to write.

## Consequences

- The Worker already keeps documents by id, whatever they belong to, so it needs no change.
- When a task goes to the Bin its description stays, and comes back with it.
- Words written offline in a task's description reach the server the same way as a note's, which adds a message per described task on connecting.
