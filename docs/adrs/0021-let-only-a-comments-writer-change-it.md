# 0021. Let only a comment's writer change it

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Tasks and notes are getting comments and reactions ([ADR-0010](0010-keep-everything-that-isnt-a-task-as-a-note.md)): "Shall we book this one?" on a venue, a 👍 on a plan. Everything else in a space is shared: any member can change any task or note, and the Worker only checks that a change comes from a member, as who it claims to be. A comment is different: it's someone's own words, and people expect only its writer to edit or delete it, and only their own reactions to be theirs to take back.

## Decision

- **Comments and reactions are synced rows**, like everything else: `comment` (what it's on, a task or a note, and its words) and `reaction` (what it's on, a task, note or comment, and which of six emoji). Who wrote each, and when, comes from its changes, as for every row.
- **Only a comment's or reaction's writer may change it.** The Worker remembers who made each one, from its first change, and refuses a change to it from anyone else. The rule is pure and tested in core's judge, beside the other refusals.
- The app only offers editing and deleting on your own comments, and taking back your own reactions.

## Alternatives considered

- **The app only** — simpler, but an old or tampered app could edit someone else's words, and nothing would stop it.
- **Comments as a Yjs document per task or note** — merges well, but makes one person's comment editable by anyone, and a comment's author and time harder to show.

## Consequences

- The Worker keeps a small table of who made each comment and reaction.
- A refused change stays in its device's outbox, as other refusals do; the app never makes one, since it only offers your own.
- Other tables stay shared as they are.
