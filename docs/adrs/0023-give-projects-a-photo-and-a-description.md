# 0023. Give projects a photo and a description

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A project's page is becoming its front page, as in Linear: a picture, a large title, a description, its properties, then its tasks and notes. A project has only a title, status and dates today. People want a photo of the house, the venue or the farm on it, and words saying what the project is.

Files already work for notes: kept by the SHA-256 of their content, sent through the Worker to R2, previewed on every device ([ADR-0017](0017-stream-files-through-the-worker-and-let-r2-check-them.md)). Words already work for notes and tasks: a TipTap document each, synced as Yjs ([ADR-0013](0013-give-tasks-a-description.md)).

## Decision

- **A project has a photo**: a synced `image_hash` (with `image_preview_hash`) on the project, the file kept and sent like a note's, so it shows on every device and offline once synced. A project without one shows its first letter on a colour of its own.
- **A project has a description**: a TipTap document named by the project's id, synced as Yjs exactly as a task's description is, and kept in step whether open or not.
- **A project's photo counts as wanted** while the project isn't deleted, or was deleted less than 30 days ago, so the daily tidy-up never clears it ([ADR-0022](0022-keep-the-bin-for-30-days.md)).
- This is schema version 8, deployed to the Worker first.

## Alternatives considered

- **The photo as an attachment on a hidden note** — no schema change, but a note nobody sees, and the photo's file tied to a note's life rather than the project's.
- **An emoji or icon instead** — less to build, but the human wanted a photo; one can still be added later.
- **A one-line summary as well as a description** — Linear has both; one description is simpler, and the first line can serve as a summary later.

## Consequences

- Every project's description is another document each device keeps in step on connecting.
- The Worker's `wantedFiles` reads projects' photos as well as notes' files.
