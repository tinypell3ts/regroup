# 0009. Drop the cancelled status

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Items had five statuses (backlog, to do, in progress, done, cancelled) and projects five (planned, in progress, paused, completed, cancelled), copied from work tools, where a cancelled task stays visible as a record of a decision. Regroup is for people planning their own lives, not teams that audit their work: in the real world, a thing you decide not to do is just crossed off and forgotten.

## Decision

- **There's no cancelled status** for items or projects. Something you won't do is deleted, into the Bin, where it can still be restored.
- **Items:** someday (`backlog`), to do (`todo`), doing (`in_progress`), done (`done`). **Projects:** planned, underway (`in_progress`), paused, done (`completed`). The stored values stay as they were; only the names people see change (see [docs/words.md](../words.md)).
- **An item or project already cancelled**, or made cancelled by a device on an older version, reads as done. Synced data can't be rewritten by a migration, and cancelled meant finished with, which done also means. `isFinished` still counts a cancelled item as finished, so nothing waits on it.

## Alternatives considered

- **Keep cancelled** — a status nobody planning their life needs, and one more choice in every status menu.
- **Turn cancelled items into deleted ones** — would mean every device writing changes for rows it didn't change, and an older device could set the status again; reading it as done needs no changes at all.
- **Keep it hidden but storable** — the same result as reading it as done, with more to explain.

## Consequences

- Status menus have four choices for items and four for projects.
- A device still on an older version can set cancelled; newer ones show that as done until it's changed.
- The list's groups are Doing, To do, Someday and Done.
