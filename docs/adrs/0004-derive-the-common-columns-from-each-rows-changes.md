# 0004. Derive the common columns from each row's changes

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

Every synced row needs to say when it was made and by whom, and when it was last changed and by whom: for "Sam moved this to Done · 2h ago", for sorting by recently updated, and for Trash. The architecture lists these as `created_at`, `created_by`, `updated_at` and `updated_by` on every row.

Each change already carries both answers: its clock reading holds the wall-clock time it was made, and it carries the user who made it. If these were ordinary synced fields, every edit would send two or three extra changes (`updated_at`, `updated_by`) alongside the field it changed, and two people editing different fields of one item would also be editing the same `updated_at` field, a conflict made up out of nothing.

## Decision

- The four columns are **not synced fields**. Each device works them out from the changes it applies to a row: `created_*` from the change with the earliest clock reading, `updated_*` from the one with the latest. The times are the readings' wall-clock time, as ISO text in UTC; the user is the change's `userId`.
- Each row also keeps `created_hlc` and `updated_hlc`, the readings they came from, so a change arriving late or out of order only moves `created_*` earlier or `updated_*` later. Applying the same changes in any order gives every device the same values.
- They're set by the same SQL statement that applies a change to a row, so they can never disagree with the fields.
- A change counts towards `updated_*` even when it loses its field to a later one: it's still an edit made at that time.
- Rows made before these columns existed (the spike's items) start with them empty, and fill in at their next change.

## Alternatives considered

- **Sync them as fields** — two or three extra changes per edit, and edits to different fields would conflict over `updated_at`.
- **Work them out when reading, from `field_version`** — no extra columns, but every list query would need a grouped join over every field's reading, and `created_by` and `updated_by` aren't in `field_version`.
- **Let the server stamp them** — it would need to send them back to every device as changes, and offline edits would show when they reached the server, not when they were made.

## Consequences

- A device that has only some of a row's changes shows the times of those. Once it has them all, it agrees with every other device.
- Times come from device clocks, so they're as right as the clock of the device that made the change; the server refuses clocks more than an hour ahead ([ADR-0002](0002-refuse-changes-stamped-far-ahead-of-the-server.md)).
- Every synced table needs the six columns, which new tables get in their migration.
