# 0016. Send files through the Worker

- **Status:** Superseded by [0017](0017-stream-files-through-the-worker-and-let-r2-check-them.md)
- **Date:** 2026-11-30

## Context

The design planned for the Worker to hand out short-lived signed links, so devices upload to and download from R2 directly. That keeps file bytes off the Worker, but the Worker then can't see what's uploaded: not its size, nor whether its content matches the hash it's stored under. With a cap per space ([ADR-0015](0015-keep-files-in-r2-capped-per-space.md)), and files that are people's IDs and medical letters, the Worker needs to.

Signed links also need an R2 access key kept as another Worker secret, and the bucket opened to the app's pages with CORS.

## Decision

- **Files go up and come down through the Worker**: `PUT` and `GET /spaces/:id/files/:hash`, each needing a session and membership of the space, like every other request.
- On the way up, the Worker refuses anything over 25 MB or past the space's cap, works out the content's SHA-256 itself and refuses it if it doesn't match, and stores it once.
- The bucket stays private, with no public or signed access.

## Alternatives considered

- **Signed links to R2** — fewer Worker requests and no file bytes through it, but no check of size or content, another secret to keep, and the bucket open to CORS.

## Consequences

- Each upload and download is a Worker request; the free plan's 100,000 a day is far more than a few people's files need, and 25 MB is well under the 100 MB a request may carry.
- Hashing 25 MB takes the Worker some time, which counts towards its CPU limit per request; to check while building.
- The design's line about signed URLs changes to this.
