# 0017. Stream files through the Worker, and let R2 check them

- **Status:** Accepted
- **Date:** 2026-11-30
- **Supersedes:** [0016](0016-send-files-through-the-worker.md)

## Context

[ADR-0016](0016-send-files-through-the-worker.md) sent files through the Worker so it could hold each space to its cap and check that a file's content matches the SHA-256 hash it's stored under, by working the hash out itself. Building it showed the catch it flagged: on the free plan a Worker gets about 10 ms of CPU per request, and hashing 25 MB takes several times that.

R2 can check a hash itself: given the SHA-256 a file should have, it refuses to store content that doesn't match.

## Decision

- **Files go up and come down through the Worker**, as in ADR-0016: `PUT` and `GET /spaces/:id/files/:hash`, each needing a session and membership of the space; the bucket stays private.
- **The Worker streams each file straight to R2 without reading it**, telling R2 the hash it's stored under; R2 refuses content that doesn't match, and the Worker answers that the file didn't arrive whole.
- **The Worker checks the size from the request's length** before storing anything: over 25 MB, or past the space's 2 GB, is refused ([ADR-0015](0015-keep-files-in-r2-capped-per-space.md)). It keeps each file's size in D1 (`file`), to know what a space holds without listing R2.
- Downloads stream back the same way, so no file passes through the Worker's memory or CPU.

## Alternatives considered

- **Hash in the Worker** (ADR-0016) — the same check, but past the free plan's CPU time for large files.
- **Trust the device's hash, and check on download** — the Worker would store whatever it was sent, and a bad upload would only be found by the next device to open it.

## Consequences

- An upload has to say its length (`Content-Length`); one that doesn't is refused.
- Two uploads to a space at the same moment could each fit under the cap and together pass it, by at most one file's size.
- File requests have their own rate limit, 600 a minute per address, since a new device fetches every photo's preview at once.
