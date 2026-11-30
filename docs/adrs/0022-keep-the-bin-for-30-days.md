# 0022. Keep the Bin for 30 days

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A space may hold 2 GB of files ([ADR-0015](0015-keep-files-in-r2-capped-per-space.md)), and a file counts until it's cleared out of R2. Nothing clears files yet, so deleting a photo or a note full of scans frees nothing, and a space can only fill. But a file can't be cleared while something in the Bin could come back with it, and the Bin keeps everything, forever.

## Decision

- **The Bin keeps what's deleted for 30 days**, then lets it go for good: it no longer lists it, and it can't be restored.
- **A file is cleared from R2** once nothing in its space refers to it: no note that isn't deleted, and nothing deleted less than 30 days ago (a file taken off a note, or on a note in the Bin). Then it stops counting towards the space's 2 GB.
- **The Worker clears files in its daily tidy-up**, asking each space which files are still wanted.

## Alternatives considered

- **Clear only files taken off notes** — a note deleted with its scans would still never free them.
- **Empty the Bin by hand** — one more thing to remember, and space never frees itself.
- **Keep the Bin longer** — 30 days is what most apps do and long enough to notice a mistake.

## Consequences

- Something deleted more than 30 days ago can't be brought back: the Bin says how long things are kept.
- The rows themselves stay as deleted rows, as now, so devices still agree; only files are removed for good.
