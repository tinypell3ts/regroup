# 0029. Read the whole log again after an update

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

A device skips a change to a table or field its version doesn't know, so an older app keeps working beside a newer one. The skipped change still moves the device's place in the server's log, so the device never asks for it again.

That lost data in real use. The phone, already updated, turned Life Admin into an area while the Mac still ran a build from before areas. The Mac skipped `kind` and moved on. Once the Mac was updated, it carried on from its place in the log, and Life Admin stayed a project there. A partner updating later would have hit the same problem, with areas, who's doing each task, and today's picks.

The server keeps every change in its log, so a device can always read it from the start. Merging a change a device already has changes nothing.

## Decision

- **Each device records the schema version it last read the log under** (`log_read_under` in `meta`).
- **When the store opens under a newer version**, or a store has none recorded, it forgets its place in the log. Its next pull reads the whole log again. Changes it skipped are merged now, and the rest change nothing.

## Alternatives considered

- **Keeping skipped changes on the device to merge after updating:** another table, and a second path for changes to go through, to save one download that's rare and small.
- **Not moving past a change the device can't read:** one change from a newer device would stop an older one syncing anything at all.
- **A one-off migration that clears the place in the log:** it would fix this update only, and every later one would need another.

## Consequences

- After each update that changes the schema, the first sync downloads the space's whole log. Today that's hundreds of changes, a few hundred kilobytes. If logs grow large, this is worth revisiting, for example by reading again only the tables and fields that are new.
- An older device still shows less than a newer one until it's updated, but it no longer loses those changes for good.
- Every schema version bump now also means a full read of the log on each device's first sync afterwards.
