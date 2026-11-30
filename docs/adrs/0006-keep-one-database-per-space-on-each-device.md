# 0006. Keep one database per space on each device

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A user can be in several spaces (for example "Us" and "Me"), and a device holds a full copy of each. Everything the device keeps for sync is per space: the rows, each field's clock reading, the outbox, the documents' Yjs state, and its place in that space's change log on the server. The store (`LocalStore`) was written for one space: it takes a space id when it opens, and its tables have no space column.

Signing out has to remove that account's data from the device, and a device signed in to one account must never show another's.

## Decision

- **Each space gets its own SQLite database on the device**, named by the space's id (`databases/<space id>.db` in the app's data folder). `LocalStore` stays as it is: one store per space, opened when it's needed.
- **A separate device database** (`databases/device.db`) holds what isn't any one space's: the signed-in account (its user id and email) and the spaces it's in, with their names, so the app opens straight into your data offline. Its schema has migrations of its own, run the same way.
- **The Tauri shell opens databases by name**, one connection each, and can delete one. Names are checked (lowercase letters, digits and dashes) before they're used in a path.
- **Signing out** forgets the session token, empties the device database, and deletes every space database.

## Alternatives considered

- **One database with a space id on every table** — every query, index and sync rule would need the space, the server's sequence numbers and the outboxes would have to be kept apart by hand, and a missed `WHERE space_id = ?` would show one space's rows in another. Signing out would mean deleting rows across every table.
- **SQLite's `ATTACH`, one main database with each space attached** — keeps one connection, but attached databases share a transaction limit and the store's SQL would need schema prefixes everywhere.
- **The account and spaces list in the keychain beside the token** — they aren't secret, the keychain is slow to read and small, and the list changes as you join spaces.

## Consequences

- Spaces can't leak into each other: they're different files.
- Signing out is deleting files.
- A query across spaces (search everything, say) would have to open each database in turn. Nothing needs one yet.
- The development space's data, in the old `regroup.db`, isn't opened any more. It's all still on the local Worker, and the file is left where it is.
