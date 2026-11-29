# Phase 01. Sync spike

- **Status:** Done
- **Started:** 2026-11-29
- **Finished:** 2026-11-29

## Goal

Prove the parts of the design most likely to fail before any feature is built on them: SQLite inside a Tauri app on Android, a WebSocket that keeps reconnecting on a phone, merging per field by hybrid logical clock, and TipTap + Yjs over the same connection. If one of them fails, the stack changes now, while it's cheap (the fallback is Electron on desktop and Capacitor on Android).

The code it leaves behind (the workspace, `packages/core`, the Worker and the app shell) is kept and built on, not thrown away.

## Scope

**In**, in the order it's built, one or a few commits each:

1. **Workspace.** Bun workspaces (`apps/*`, `packages/*`), strict TypeScript, and `bun run check` (typecheck every package, then `bun test`). AGENTS.md gets its commands and layout.
2. **Hybrid logical clock** in `packages/core`: create, compare, and update it when receiving a remote clock. Table-driven tests, including a device whose clock is behind or ahead.
3. **Change format and merging** in `packages/core`: a Zod schema for a change, and a pure per-field last-write-wins merge. Table-driven tests for every row of the conflict table in the architecture doc that applies to fields.
4. **Worker and Durable Object** in `apps/worker`: one hard-coded space, one development token from `.env`, a WebSocket with hibernation. It merges incoming changes into its SQLite with `packages/core`, numbers them in a change log, acknowledges them, sends them to the other connected devices, and replays everything after a given number to a device that asks. Run locally with `wrangler dev`.
5. **App shell** in `apps/app`: Tauri 2, React, Vite, Tailwind and shadcn, building for macOS and Android.
6. **Local SQLite** in the app: one `item` table (`id`, `title`, `status` and the common columns), the `outbox` and `sync_state`, with each edit written to the row and the outbox in one transaction.
7. **Sync client**: connects to the Worker, sends the outbox, applies what comes back, and reconnects with backoff, when the app opens or regains focus, and when the network returns.
8. **A bare list screen**: add an item, edit its title and status, with a visible online/offline indicator and a button to go offline on purpose.
9. **One TipTap document** shared by all devices, its Yjs updates sent over the same WebSocket and stored in the Durable Object.

**Out:**

- Windows. Tauri's Windows support is mature and the code is the same as on macOS, so it carries less risk than Android. Building on Windows needs a VM or another machine, and this Mac hasn't the disk space for a VM yet.
- Accounts, spaces and invites: one development token and one space stand in. Better Auth is well understood and low risk.
- Projects, labels, dependencies, the timeline, files, comments and search.
- Styling beyond shadcn's defaults.
- Snapshots and compaction: a new device replays the whole log, which is fine at this size.
- A migration framework: the spike's schema is created once. Changes carry `schema_version`, but nothing reads it yet. *(Built after all: see the outcome.)*
- Deploying to Cloudflare. Devices on the same Wi-Fi reach `wrangler dev` on the Mac. Deploying needs a Cloudflare account and the human's OK.

## Acceptance criteria

- [x] `bun run check` passes, and the clock and merge tests cover every case listed in steps 2 and 3. *(145 tests; each rule was also broken on purpose to check a test fails.)*
- [x] The app builds and runs on macOS and on Android (a real phone, not only the emulator). *(macOS, the Android 17 emulator, and a Nothing phone on Android 16 over USB: as a fresh install it pulled every item and the whole document, an item added on it reached the Mac in under a second, and one added just before force-stopping it was saved and synced.)*
- [x] With two devices online, an item added or edited on one appears on the other within a second. *(About 6ms between simulated devices in `sync-e2e`; under half a second from the emulator to the Mac app, by screenshot.)*
- [x] Both offline, different fields of the same item edited on each, then reconnected: both changes are kept on both devices. *(`sync-e2e` against the Worker, and the store's tests.)*
- [x] Both offline, the same field edited on each, then reconnected: the edit with the later clock wins on both devices, whichever device reconnects first. *(`sync-e2e`, both orders.)*
- [x] An edit made after a device has received another device's change to the same field always wins over that change, even when the second device's clock is behind. *(The clock's, merge's and store's tests, with clocks set behind by seconds and a minute.)*
- [x] Two devices typing in the TipTap document at the same time: the text merges and nothing is lost. The same after editing it on both while offline. *(`sync-e2e` for both. In the apps: text typed on the emulator appeared live on the Mac; typed on the emulator while offline as another device added a paragraph, both paragraphs ended up on every device.)*
- [x] The Android app sent to the background for 10 minutes (screen off), then opened: it reconnects and catches up with no manual refresh. *(Emulator: sent home with the screen off for 10 minutes; at minute 9 another device added a paragraph to the document, and edits made on the Mac changed four items. On opening, the app showed Synced with all of it. Its process stayed alive throughout.)*
- [x] The app killed straight after an edit: the edit is still there when it restarts, and it syncs. *(Android emulator: force-stopped 0.3 seconds after Enter; the item was there on restart and reached the Mac once sync was built.)*
- [x] A device installed fresh after the others have made changes gets all of them. *(`sync-e2e`, items and the document.)*
- [x] Restarting `wrangler dev`: no data is lost, and the devices reconnect by themselves. *(With both apps open: they showed Connecting… while it was down, an item added on the emulator meanwhile reached the Mac after the restart with no help, and a fresh device got the whole document from the restarted server.)*

## Risks and open questions

- **SQLite in Tauri on Android** is the part least likely to work. Tauri's SQL plugin is the first choice; if it fails on Android, try another SQLite plugin before falling back to Capacitor.
- **A real phone reaching `wrangler dev`** on the Mac over Wi-Fi needs it bound to the network, not only localhost, for the length of the spike. It uses a development token, and nothing private is in the data.
- **Last write wins trusts device clocks.** A device whose clock runs ahead can win over an edit made later in real time, if it hadn't seen that edit. The clock only guarantees that an edit made *after seeing* another orders after it. Fine for this app; the tests should show exactly where the line is.
- **Setup needed on this Mac before the app steps:** about 30GB of free disk (the NDK, an emulator image and Rust's build output), Rust (`rustup`), the Android NDK (from Android Studio's SDK Manager), `JAVA_HOME` pointing at Android Studio's bundled Java, `ANDROID_HOME` set, and the Android Rust targets. Bun 1.3, the Android SDK and Xcode's command line tools are already installed.

## Outcome

**Every risky part of the design works**, so the stack stays as planned: Tauri on macOS and Android, SQLite on the device, per-field merging by hybrid logical clock, one WebSocket to a Durable Object per space, and TipTap on Yjs over the same connection. All eleven criteria pass, on macOS, the Android emulator and a real Android phone.

**Built** (kept and built on): the Bun workspace and `bun run check`; in `packages/core`, the clock, the change format, per-field merging, the server's checks on each change, the sync protocol, UUIDv7 ids, the device's local store with migrations, and the sync client with reconnecting and documents; the Worker and its Durable Object; the app shell with the Linear theme, a list of items with editable titles and statuses, and a shared document. The smoke and `sync-e2e` scripts check the Worker end to end.

**Learnt:**

- **Tauri's SQL plugin can't hold a transaction across calls** (it uses a connection pool), so the app runs SQLite through two commands of its own on one `rusqlite` connection ([ADR-0003](../adrs/0003-run-the-apps-sqlite-through-our-own-rusqlite-commands.md)).
- **Android 17 blocks apps from other machines on the local network** without a new permission, which includes the emulator's `10.0.2.2` for this computer. In development, `adb reverse` forwards the phone's own `127.0.0.1` to the Mac instead; a deployed Worker on the internet isn't affected.
- **A device clock running far ahead would drag every clock forward for good**, so the server refuses changes stamped over an hour ahead of it ([ADR-0002](../adrs/0002-refuse-changes-stamped-far-ahead-of-the-server.md)).
- **Radix menus lock scrolling by resetting `<body>`'s padding**, which pushed the page under Android's status bar; the safe-area padding lives on `#root`.
- **Core and TipTap each bring a copy of Yjs**, and two copies in one bundle break its type checks; Vite dedupes it.
- On this Mac, typing into the app from a script needs Accessibility permission, which wasn't given, so edits were driven on the emulator with `adb` and checked on the Mac by screenshot and by reading its SQLite.

**Left for later:** Android's launch screen still shows Tauri's default icon, until the app has icons of its own.

**Changed from the plan:**

- Windows left out, for want of disk space for a VM.
- The spike's `item` table has no common columns (`created_at` and the rest); the next phase adds them.
- Sync connects over `adb reverse` rather than the Mac's address on the Wi-Fi, because of Android 17's local network rule.
- A migration framework was built after all, since documents needed a second migration.

**ADRs:** [0001](../adrs/0001-use-bun-for-packages-scripts-and-tests.md) (Bun), [0002](../adrs/0002-refuse-changes-stamped-far-ahead-of-the-server.md) (refusing clocks far ahead), [0003](../adrs/0003-run-the-apps-sqlite-through-our-own-rusqlite-commands.md) (our own SQLite commands).
