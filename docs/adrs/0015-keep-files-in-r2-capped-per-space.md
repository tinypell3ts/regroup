# 0015. Keep files in R2, capped per space

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Notes are getting photos and files ([ADR-0010](0010-keep-everything-that-isnt-a-task-as-a-note.md)): scans, contracts, medical letters, screenshots. They need storing somewhere every device in a space can reach, on a free tier that never pauses.

Cloudflare R2 is the obvious home: 10 GB stored, a million uploads and ten million downloads a month free, and downloads never billed. But switching it on needs a card on the Cloudflare account, and past the free tier it bills (about $0.015 per GB a month) rather than stopping. Everything else Regroup uses stops or refuses at its limit.

## Decision

- **Files are kept in R2**, one bucket, each file under its space and the SHA-256 hash of its content, so the same file is stored once however often it's attached.
- **The human switches R2 on**, adding the card themselves; nothing in the app or its scripts handles payment details.
- **Each space may hold up to 2 GB** of files, and **each file may be up to 25 MB**. The Worker refuses an upload past either, so a handful of spaces stay well inside the free 10 GB, and usage can't creep into billing.
- A file counts towards its space from its upload until it's cleared out; the same file attached twice counts once.

## Alternatives considered

- **No card, so no files yet** — keeps everything stop-at-the-limit, but leaves notes without photos and scans, the thing people most want to keep.
- **Files in the Durable Object's SQLite** — no card, but rows hold at most 2 MB, so files would be split into pieces, and the 5 GB it shares with everything else would fill up.
- **Bigger limits** (100 MB a file, 4 GB a space) — room for videos, but two full spaces would use most of the free tier.

## Consequences

- The Worker keeps a count of each space's stored bytes, in D1, to refuse uploads past the cap.
- Usage is still worth a glance in Cloudflare's dashboard now and then, as R2 bills rather than stops.
- Clearing out files no longer attached to anything is needed before spaces fill up; until then deleting a file doesn't free its space.
