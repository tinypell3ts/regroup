# Phase 01. Sync spike

- **Status:** Agreed
- **Started:** —
- **Finished:** —

## Goal

Prove the parts of the design most likely to fail before any feature is built on them: SQLite inside a Tauri app on Android, a WebSocket that keeps reconnecting on a phone, merging per field by hybrid logical clock, and TipTap + Yjs over the same connection. If one of them fails, the stack changes now, while it's cheap (the fallback is Electron on desktop and Capacitor on Android).

The code it leaves behind (the workspace, `packages/core`, the Worker and the app shell) is kept and built on, not thrown away.

## Scope

**In**, in the order it's built, one or a few commits each:

1. **Workspace.** Bun workspaces (`apps/*`, `packages/*`), strict TypeScript, and `bun run check` (typecheck every package, then `bun test`). AGENTS.md gets its commands and layout.
2. **Hybrid logical clock** in `packages/core`: create, compare, and update it when receiving a remote clock. Table-driven tests, including a device whose clock is behind or ahead.
3. **Change format and merging** in `packages/core`: a Zod schema for a change, and a pure per-field last-write-wins merge. Table-driven tests for every row of the conflict table in the architecture doc that applies to fields.
4. **Worker and Durable Object** in `apps/worker`: one hard-coded space, one development token from `.env`, a WebSocket with hibernation. It merges incoming changes into its SQLite with `packages/core`, numbers them in a change log, acknowledges them, sends them to the other connected devices, and replays everything after a given number to a device that asks. Run locally with `wrangler dev`.
5. **App shell** in `apps/app`: Tauri 2, React, Vite, Tailwind and shadcn, building for macOS, Windows and Android.
6. **Local SQLite** in the app: one `item` table (`id`, `title`, `status` and the common columns), the `outbox` and `sync_state`, with each edit written to the row and the outbox in one transaction.
7. **Sync client**: connects to the Worker, sends the outbox, applies what comes back, and reconnects with backoff, when the app opens or regains focus, and when the network returns.
8. **A bare list screen**: add an item, edit its title and status, with a visible online/offline indicator and a button to go offline on purpose.
9. **One TipTap document** shared by all devices, its Yjs updates sent over the same WebSocket and stored in the Durable Object.

**Out:**

- Accounts, spaces and invites: one development token and one space stand in. Better Auth is well understood and low risk.
- Projects, labels, dependencies, the timeline, files, comments and search.
- Styling beyond shadcn's defaults.
- Snapshots and compaction: a new device replays the whole log, which is fine at this size.
- A migration framework: the spike's schema is created once. Changes carry `schema_version`, but nothing reads it yet.
- Deploying to Cloudflare. Devices on the same Wi-Fi reach `wrangler dev` on the Mac. Deploying needs a Cloudflare account and the human's OK.

## Acceptance criteria

- [ ] `bun run check` passes, and the clock and merge tests cover every case listed in steps 2 and 3.
- [ ] The app builds and runs on macOS, on Windows and on Android (a real phone, not only the emulator).
- [ ] With two devices online, an item added or edited on one appears on the other within a second.
- [ ] Both offline, different fields of the same item edited on each, then reconnected: both changes are kept on both devices.
- [ ] Both offline, the same field edited on each, then reconnected: the edit with the later clock wins on both devices, whichever device reconnects first.
- [ ] An edit made after a device has received another device's change to the same field always wins over that change, even when the second device's clock is behind.
- [ ] Two devices typing in the TipTap document at the same time: the text merges and nothing is lost. The same after editing it on both while offline.
- [ ] The Android app sent to the background for 10 minutes (screen off), then opened: it reconnects and catches up with no manual refresh.
- [ ] The app killed straight after an edit: the edit is still there when it restarts, and it syncs.
- [ ] A device installed fresh after the others have made changes gets all of them.
- [ ] Restarting `wrangler dev`: no data is lost, and the devices reconnect by themselves.

## Risks and open questions

- **SQLite in Tauri on Android** is the part least likely to work. Tauri's SQL plugin is the first choice; if it fails on Android, try another SQLite plugin before falling back to Capacitor.
- **Windows** runs in a Windows 11 on Arm virtual machine on this Mac (Tauri can't reliably build Windows installers on a Mac itself). It builds and runs an Arm build of the app, which proves the app works on Windows. An x64 installer for ordinary PCs comes later, from the VM or a GitHub Actions build. The repo is cloned inside the VM rather than shared from the Mac, because building Rust over a shared folder is slow.
- **A real phone reaching `wrangler dev`** on the Mac over Wi-Fi needs it bound to the network, not only localhost, for the length of the spike. It uses a development token, and nothing private is in the data.
- **Last write wins trusts device clocks.** A device whose clock runs ahead can win over an edit made later in real time, if it hadn't seen that edit. The clock only guarantees that an edit made *after seeing* another orders after it. Fine for this app; the tests should show exactly where the line is.
- **Setup needed on this Mac before starting:** about 100GB of free disk (the Windows VM takes around 64GB, and the NDK, an emulator image and Rust's build output take most of the rest), a VM app (UTM or VMware Fusion, both free for personal use) with Windows 11 on Arm, Rust (`rustup`), the Android NDK (from Android Studio's SDK Manager), `JAVA_HOME` pointing at Android Studio's bundled Java, `ANDROID_HOME` set, and the Android Rust targets. Bun 1.3, the Android SDK and Xcode's command line tools are already installed.

## Outcome

Filled in when the phase ends.
