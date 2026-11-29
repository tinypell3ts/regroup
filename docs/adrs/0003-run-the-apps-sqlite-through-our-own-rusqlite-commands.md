# 0003. Run the app's SQLite through our own rusqlite commands

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

Every local edit has to write the row, the field's clock reading and the outbox together, or not at all: an edit that reaches the row but not the outbox would never sync, and one that reaches the outbox but not the row would vanish from the screen. So the front end needs real transactions in the device's SQLite, on macOS, Windows and Android.

Tauri's SQL plugin (`tauri-plugin-sql`) is the obvious choice, but it runs queries on a connection pool. A `BEGIN`, the statements and a `COMMIT` sent as separate calls can land on different connections, so a transaction can't be relied on. The merge rules also need to be tested, and the plugin can't run outside the app.

## Decision

- The Tauri shell has two commands of its own (`apps/app/src-tauri/src/lib.rs`), on one `rusqlite` connection behind a lock: `db_batch` runs a list of statements in one transaction, and `db_select` runs a query and returns rows as objects.
- `rusqlite` is built with SQLite bundled, so every platform runs the same SQLite version. The database is `tiny-planner.db` in the app's data folder, in write-ahead-log mode, so a committed edit survives the app being killed.
- All the SQL is written in TypeScript, in `packages/core/src/store.ts`, against a two-method `Sql` interface. The app passes it the Tauri commands; the tests pass it Bun's built-in SQLite. The Rust side has no rules of its own.

## Alternatives considered

- **Tauri's SQL plugin** — no transactions across calls, and its JavaScript API can't be swapped for Bun's SQLite in tests.
- **SQLite compiled to WebAssembly in the web view** (wa-sqlite) — runs anywhere, but stores its data in the web view's storage, which an operating system can clear, and it's slower.
- **All the store logic in Rust** — real transactions too, but the sync rules would then live in two languages, and core's TypeScript tests couldn't cover them.

## Consequences

- One connection serialises every query. That's fine for one person's data; if it ever shows up as slow, reads can get their own connection.
- The front end can run any SQL on its own database. It's our code behind a content security policy, the same trust the SQL plugin would give it.
- `bun run check` doesn't build the Rust side, so a change under `src-tauri/` needs a build to check it.
