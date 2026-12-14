<p align="center">
  <img src="apps/app/src-tauri/icons/icon.png" width="160" alt="Regroup's logo: a smiling planet with a ring around it, on yellow">
</p>

<h1 align="center">Regroup</h1>

<p align="center">
  A shared planner for everything you're meant to be remembering.
</p>

<p align="center">
  macOS · Android · Windows &nbsp;|&nbsp; Tauri 2 · React · TypeScript · SQLite · Yjs · Cloudflare Workers
</p>

---

## What it is

You know the list. The boiler service, the kids' school forms, the dentist you keep meaning to ring, the house move, the holiday nobody's booked. It lives in your head, three notes apps and the back of an envelope, and something always slips.

Regroup is one place for all of it. It shows you what actually needs doing today, and you can share it with whoever you live with, so you're both looking at the same list. It works fully offline and syncs when it can, on Mac, Windows and Android.

I built it to keep track of everything in my life the way I keep track of work, in Linear. Especially good for my spicy-brained friends.

### Built on Getting Things Done

Regroup leans on the principles of David Allen's *Getting Things Done*:

- **Get it out of your head.** Anything can be captured in a couple of taps: a task from the round **+**, or a link, photo or PDF from any app's share menu, saved as a note. A mind that doesn't have to remember things can get on with doing them.
- **Areas and projects, side by side.** *Areas* are things you look after that are never finished: Home, Money, Health, the kids. *Projects* have a finish line: "Move house" will be done one day, "Home" never will.
- **Choose today's work on the day.** **What's on** splits Today into what *has* to happen (overdue or due today) and what you *choose* to do, picked each morning from everything you could do, not booked weeks ahead on a calendar where plans slip. Unfinished picks are offered again the next day, never shown as late.
- **Someday and Waiting on.** Ideas you're not ready to act on go to Someday, out of the way. Tasks that are waiting on another task say so, and the timeline shows when a plan no longer adds up.

### What you can do

- **Tasks** with statuses, priorities, labels, steps, start and due dates, key dates, and who's doing it
- **Notes**, sorted into sections, holding rich text, links with their page's title and picture, photos and files, and linked to the tasks they're about
- **A timeline** for each project and for everything at once, with dependency arrows, conflicts flagged, and one button to move later tasks back
- **Comments and reactions** on tasks and notes, with a mark on anything new to you
- **⌘K for everything**: every action has a keyboard shortcut and is in the command menu
- **Themes**: Black, White, or a gradient from any two colours, contrast-tested

---

## Under the hood

**Sync engine**

- ✅ Offline-first: every device holds a full copy in SQLite, and the UI never waits on the network
- ✅ Own sync engine, written from scratch (Yjs only for rich text)
- ✅ Hybrid logical clocks, with changes stamped over an hour ahead of the server refused
- ✅ Per-field last-writer-wins merging: idempotent, order-independent, every device converges
- ✅ One pure TypeScript core shared by client and server, so both sides merge identically
- ✅ Transactional outbox: the row, its field clocks and the outbox written in one SQLite transaction (WAL), so a killed app loses nothing
- ✅ A WebSocket per space, with backoff and jitter, a heartbeat for dead sockets, and reconnect on foreground or network return
- ✅ Yjs CRDTs for notes, over the same socket, including edits made offline to notes that aren't open
- ✅ Every change carries its schema version; an updated client replays the log for fields it used to skip
- ✅ Content-addressed files (SHA-256) in R2: no conflicts, deduplicated, queued for upload while offline

**Multiplayer**

- ✅ Shared spaces, each with its own Cloudflare Durable Object holding the change log and documents
- ✅ Real-time co-editing of notes, and every change pushed live to every connected device
- ✅ Invite codes in Crockford base 32: single use, seven-day expiry, stored hashed, redeemed in one transaction
- ✅ Membership checked on every request, and every five minutes on open sockets
- ✅ The server enforces authorship: only a comment's writer can change it

**Performance**

- ✅ Android cold start measured with a repeatable script (10 runs, Android's own *fully drawn*): **813 → 681 ms** median
- ✅ Code-splitting: the editor, calendar and other pages load after the first draw
- ✅ Splash screen held until the first paint, so there's no blank frame; sync deferred until after it
- ✅ Same times in aeroplane mode: the network is nowhere on the critical path
- ✅ WebSocket hibernation on the server, so idle connections cost nothing

**Multi-platform**

- ✅ One React and TypeScript codebase in Tauri 2, with a small Rust layer for SQLite, the keychain and files
- ✅ macOS, Android, and Windows (cross-compiled from the Mac)
- ✅ Native where it counts: Android's share menu, Back button and system bars; the macOS title bar
- ✅ Session tokens in the OS keychain: macOS Keychain, Android Keystore, Windows Credential Manager

**Security**

- ✅ Passwords stretched on the device (PBKDF2-SHA256, 600k rounds) to fit the free tier's 10 ms of CPU per request; the server keeps only a peppered HMAC
- ✅ Session tokens stored only as SHA-256 hashes, with a 90-day sliding expiry
- ✅ Rate limits per IP address, and a lockout per email after repeated wrong passwords
- ✅ SSRF-safe link previews: private, loopback and cloud metadata addresses refused, every redirect rechecked
- ✅ Android release builds aren't debuggable and are kept out of cloud backups

**Cost**

- ✅ £0 to run: Workers, D1, Durable Objects and R2, all on free tiers that never pause

**Quality**

- ✅ 955 tests, table-driven for the merge, clock, scheduling and timeline rules
- ✅ End-to-end sync suite: simulated devices, each with its own SQLite, syncing through a real Worker
- ✅ TypeScript strict with no `any`, and Zod at every boundary

**Trade-offs**

- ⚖️ **Per-field last-writer-wins, with CRDTs only for rich text.** Rows stay plain SQL, easy to query and inspect. The cost: two people changing the same field at once keep only the later edit, which for a title or a due date is what people expect.
- ⚖️ **Our own SQLite commands in Rust, not Tauri's SQL plugin** ([ADR-0003](docs/adrs/0003-run-the-apps-sqlite-through-our-own-rusqlite-commands.md)). The plugin's connection pool can't hold a transaction across calls, and the outbox depends on one. The SQL stays in TypeScript behind a two-method interface, so the tests run it on Bun's SQLite.
- ⚖️ **One database per space on each device** ([ADR-0006](docs/adrs/0006-keep-one-database-per-space-on-each-device.md)). No `space_id` on every query waiting to be forgotten, separate logs and outboxes for free, and leaving a space is deleting a file.
- ⚖️ **Our own accounts, with passwords stretched on the device** ([ADR-0005](docs/adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md)). It keeps sign-in inside the free tier's 10 ms of CPU. The cost: no password reset by email yet.
- ⚖️ **Files streamed through the Worker, with R2 checking the hash** ([ADR-0017](docs/adrs/0017-stream-files-through-the-worker-and-let-r2-check-them.md)). Hashing in the Worker would blow the CPU limit on large files, and a file never sits in the Worker's memory.
- ⚖️ **Our own timeline, not a Gantt library** ([ADR-0008](docs/adrs/0008-build-our-own-timeline.md)). The layout is pure and tested in core, works with a finger, and takes the app's theme.

The full design is in [docs/architecture.md](docs/architecture.md).

---

## How it's built

Regroup is built with AI coding agents, and the repo is set up so they build it the way I would. I decide what gets built and how, and agree every plan and decision before any code is written. The agents do most of the typing, inside rules that keep every change small, tested and documented. The docs are as much a part of the project as the code:

- 📘 **[AGENTS.md](AGENTS.md)**: the working agreement every agent reads first. Conventions, commands, security rules, the commit format, and what an agent may and may not do: it commits, I review and push.
- 🗺️ **[docs/phases](docs/phases/)**: work comes in small phases, each with a goal, a scope and acceptance criteria agreed before it starts. One at a time, and not done until the criteria pass, measured where they can be.
- 🧭 **[docs/adrs](docs/adrs/)**: 29 Architecture Decision Records, each written when the decision was made, so the reasoning outlives the conversation that produced it.
- 🏗️ **[docs/architecture.md](docs/architecture.md)**: the design, with a status table kept true in the same commit as the code it describes.
- 🗣️ **[docs/words.md](docs/words.md)**: a glossary of the everyday words people see (tasks, not items; Bin, not Trash), so the app speaks one language whoever wrote the screen.
- 🧪 **Rules in pure code**: anything that matters (merging, clocks, scheduling) lives in pure TypeScript with table-driven tests, so a change to a rule is checked by tests, not by eye.
- 📦 **Small commits, each green**: Conventional Commits straight to `main`, around 200 lines, with their tests and docs in the same commit.

---

## Getting started

### What you need

- [Bun](https://bun.sh) 1.3 or later
- [Rust](https://rustup.rs) (stable)
- On macOS, Xcode's command line tools (`xcode-select --install`)
- For Android: Android Studio's SDK and NDK, and the Android Rust targets (see [Android](#android) below)

### 1. Install and check

```bash
git clone https://github.com/tinypell3ts/regroup.git
```

```bash
cd regroup && bun install
```

```bash
bun run check
```

`check` typechecks every package and runs every test. It's what has to pass before every commit.

### 2. Run the sync server locally

The Worker needs two secrets. Copy the example file:

```bash
cp apps/worker/.env.example apps/worker/.env
```

Then fill in `apps/worker/.env`:

- `AUTH_PEPPER`: a long random string, from `openssl rand -hex 32`.
- `SIGNUP_KEY`: the key anyone signing up needs, like an invite code. Make one with:

```bash
(cd apps/worker && bun -e 'import { newInviteCode } from "@regroup/core"; console.log(newInviteCode())')
```

Start the Worker. This applies the database migrations locally and serves at `http://127.0.0.1:8787`, with all data kept in `apps/worker/.wrangler/`:

```bash
bun run --cwd apps/worker dev
```

With it running, you can check it end to end in another terminal:

```bash
bun run --cwd apps/worker smoke
```

```bash
bun run --cwd apps/worker sync-e2e
```

### 3. Run the app on macOS

```bash
bun run --cwd apps/app tauri:dev
```

This opens **Regroup Dev**, a development build with its own data and keychain item, pointed at the local Worker and reloading as you edit. The first Rust build takes a few minutes. Sign up with any email, a password of eight characters or more, and the `SIGNUP_KEY` you made.

To see sync working, sign up on a second device (or a second account), make an invite code from the account menu, and join with it.

### Android

Install the Android targets:

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` for your Android Studio install. With an emulator running or a phone connected over USB, let it reach the local Worker, then start the app:

```bash
adb reverse tcp:8787 tcp:8787
```

```bash
bun run --cwd apps/app tauri android dev
```

### Windows

The Windows app is cross-built from a Mac. You'll need the `x86_64-pc-windows-msvc` Rust target, `cargo install --locked cargo-xwin`, and `brew install llvm lld` with both on your `PATH`:

```bash
bun run --cwd apps/app tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle
```

### Pointing builds at your own server

Development builds use the local Worker. Release builds use the deployed one, so to run your own, create a D1 database and an R2 bucket in your Cloudflare account, put the database's id in `apps/worker/wrangler.jsonc`, set `AUTH_PEPPER` and `SIGNUP_KEY` as Wrangler secrets, and deploy:

```bash
bun run --cwd apps/worker deploy
```

Then set `VITE_SYNC_URL` in `apps/app/.env` (see `apps/app/.env.example`) to your Worker's `wss://` address.

Every command, including release builds, signing and the cold-start benchmark, is in [AGENTS.md](AGENTS.md#commands).

---

## Repository layout

```
apps/
  app/        the Tauri app: React front end (src/) and Rust shell (src-tauri/)
  worker/     the Cloudflare Worker: accounts, spaces, files, and a Durable Object per space
packages/
  core/       the rules both sides share: clock, changes, merging, scheduling, the store (pure TypeScript, tested)
docs/
  architecture.md   the design, and what's built
  adrs/             why each decision was made
  phases/           what each phase set out to do, and how it went
```
