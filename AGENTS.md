# AGENTS.md

Guidance for AI coding agents (and humans) working in this repo. Nested `AGENTS.md` files in subfolders add local rules. The nearest one wins for its folder.

## Project purpose

Regroup is a Linear-style planner for life projects, shared by a small group of people (to begin with, two partners). Projects hold items; items have statuses, priorities, labels, dates and dependencies, shown as a list and on a timeline. Projects and items carry documents, files and comments.

It is **offline-first**: every device holds a full copy of the data in SQLite and the UI reads and writes only that copy. Sync happens in the background, live when online and queued when not. It runs on **Windows, macOS and Android**, and it must cost **nothing to run**: every hosted piece stays on a free tier that never pauses.

How it's built is in [docs/architecture.md](docs/architecture.md); why, in [docs/adrs/](docs/adrs/); what's being built now, in [docs/phases/](docs/phases/).

## Working agreement

- Work in **small phases**, each written up in `docs/phases/` from [the template](docs/phases/template.md), with acceptance criteria agreed with the human before it starts. One phase is in progress at a time. Don't start a phase until the previous one's criteria pass, and mark it done in its file when they do.
- **Everything is committed straight to `main`.** No branches, no pull requests. That makes each commit the unit of review, so each one has to be small, focused and green on its own (see [Commits](#commits--conventional-commits)).
- **Shared code gets its own commit first.** When a second caller needs something another already has (the rule of two), move it into a shared package in a `refactor:` commit that moves the first caller onto it too, then build the feature on top in the next commit. A commit is either new shared code or a feature built on it, never both.
- **Agents commit; the human pushes.** An agent may stage and commit its own work on `main`: `git add -A -- <paths>` (`-A --` stages deletions too), one Conventional Commit per concern.

  Only the agent's own changes go in. Before starting, it runs `git status`: if the human has uncommitted or staged changes, it leaves them alone, and if it needs to change one of those files, it asks first. Before each commit, it checks `git diff --cached` holds exactly the changes it means to commit, and nothing someone else staged.

  The human pushes and tags. An agent never pushes or force-pushes, never rewrites a commit that's been pushed (no rebase, reset or amend), never creates, merges or deletes branches unless the human asks, never tags, never commits a file it didn't write or change, and never commits with `--no-verify`. It may amend its own latest commit to fix it only while that commit is unpushed (`git branch -r --contains HEAD` prints nothing); otherwise it fixes forward with a new commit.
- After each step: run the check command (see [Commands](#commands)), commit, then explain to the human **what you did, why, and an everyday analogy** for the main idea. Give a verify command and `git show --stat HEAD` for them to review before pushing, then **stop for questions**. Explain a finished phase the same way.
- **A change is not done without tests and docs, in the same commit.** New code gets tests. New or changed behaviour gets docs (`docs/architecture.md`, ADRs, the phase file, and `AGENTS.md` if layout or commands change).
- **Record decisions as ADRs as you go.** When a decision that shapes the architecture, the sync rules, the data model or the cost is made, write its ADR in `docs/adrs/` in the same piece of work, as `NNNN-short-title.md` (numbered in order, starting at `0001`) from [the template](docs/adrs/template.md). One ADR per decision, at the time it's made: never backfill past decisions (an earlier decision gets an ADR only when it's revisited). Never edit an accepted ADR's decision: write a new one and mark the old one superseded.

## Commits — Conventional Commits

Every commit follows [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>(<scope>)!: <summary>

<body>

<footers>
```

**Each commit is one concern, and `main` stays green.**

- One logical change per commit: a feature with its tests and docs, a fix, a refactor. Don't mix a refactor with a behaviour change, or reformatting with logic: split them.
- Aim for about 200 changed lines and never more than 400. Tests and docs count; lockfiles (`bun.lock`, `Cargo.lock`), generated migration snapshots, app icons, Tauri's Android project in `apps/app/src-tauri/gen/android/` and files in `components/ui/` exactly as their tools generated them don't (an edit to one of those does). Reviewers find far fewer bugs past about 400 lines, and small changes are easier to revert ([Google's guide to small changes](https://google.github.io/eng-practices/review/developer/small-cls.html)). Plan the split before writing the code, not when the diff is already large.
- The check command passes before every commit, so any commit can be checked out, reverted or used with `git bisect`.
- No work-in-progress, "fix typo" or "address review" commits on `main`. Fix your own unpushed commit by amending it; fix a pushed one with a new commit that says what it fixes.

**Type** (lowercase):

| Type | Use for |
|---|---|
| `feat` | new behaviour |
| `fix` | a bug fix |
| `refactor` | restructuring with no change in behaviour |
| `perf` | a change that only makes something faster or cheaper |
| `test` | adding or changing tests only |
| `docs` | docs only (`docs/`, ADRs, phases, `AGENTS.md`) |
| `build` | dependencies, toolchain, TypeScript or Tauri config |
| `ci` | automated checks and builds |
| `chore` | other housekeeping (`.gitignore`, fixtures that aren't tests) |
| `revert` | undoing an earlier commit (`git revert`, which writes the body) |

**Scope** (optional, one word, lowercase) names the part changed: `app`, `worker`, `core`, `sync`, `db`, `auth`, `ui`, `editor`, `timeline`, `files`, `spike`, `phase`, `adr`, `deps`. Leave it out for repo-wide changes.

**Summary:**

- Imperative mood, as if finishing "this commit will…": `add`, not `added` or `adds`.
- Lowercase after the colon, no full stop at the end.
- 72 characters at most including the prefix; aim for 50.
- Says what changes, specifically: `feat(sync): merge changes per field by clock`, not `feat: update sync`.

**Body** (after a blank line): why the change was made and what it affects, not how the code does it. Wrap at 72 characters. Required whenever the reason isn't obvious from the summary.

**Breaking changes** get `!` after the type or scope and a `BREAKING CHANGE:` footer. Here that includes anything that changes the shape of a synced change, the local or server schema, or the merge rules: devices on an older version will sync differently afterwards, and the history should say so.

**Footers** (after a blank line), `Token: value`: `BREAKING CHANGE:`, `Refs: docs/adrs/0003-…md` to point at the ADR a commit implements.

**No AI attribution, anywhere.** Commit messages, code and docs never mention Claude as their author, an AI assistant or "generated by", and commits carry no `Co-Authored-By` trailer for one. The one exception is the README's **How it's built**, which describes, in the human's words, how the project is built with AI coding agents.

## Words people see

Regroup is for people organising their lives, not engineers, so everything people see (labels, buttons, messages, the Worker's errors) uses the everyday words in [docs/words.md](docs/words.md): tasks not items, waiting on not blocked by, Bin not Trash. The code keeps its own names. A word that isn't in the glossary goes there, in plain British English, before it ships.

## Describing the project

**No phase numbers or commit hashes in code or comments.** ADRs, phase files and commit messages may name phases. Plans move and numbers go stale, so code says what's true now.

**Code and comments don't cite ADRs either.** A comment says what the code does and why, in its own words: "dates stay plain strings, so a date never moves across a time zone", not "see ADR-0004". Docs may link ADRs.

## Docs

- [docs/architecture.md](docs/architecture.md) is the design. Its **Status** section says which parts are built; keep it true in the same commit as any change that builds, changes or drops a part. When the code and the doc disagree, fix one of them in that commit.
- [docs/adrs/](docs/adrs/) records why, one decision per file, from [the template](docs/adrs/template.md).
- [docs/phases/](docs/phases/) holds one file per phase, from [the template](docs/phases/template.md): its goal, scope and acceptance criteria, agreed before it starts, and its outcome when it's done.

## Repo layout

Current:

```
.
├── README.md            # what Regroup is, the engineering behind it, and getting started
├── AGENTS.md            # this file (CLAUDE.md points here)
├── CLAUDE.md
├── .gitignore
├── package.json         # Bun workspaces (apps/*, packages/*) and the root scripts: check, typecheck
├── bun.lock
├── tsconfig.base.json   # strict, noUncheckedIndexedAccess; every package's tsconfig extends it
├── packages/
│   └── core/            # the rules every device and the server apply the same way (pure TypeScript)
│       └── src/         # hlc (the clock), change (the change format), merge (per-field merging), judge (what the server takes), protocol (sync messages), id (uuidv7), bytes (base64), sortkey (fractional sort keys: the order you choose), dates (calendar days as YYYY-MM-DD: checking, adding days, today, overdue), due (unfinished tasks with a due date, grouped Overdue, Today, This week and Later), schedule (finish-to-start dependencies: blocked, loops, conflicts, shifting dependants), timeline (the timeline's layout: the days shown, bars, months and weeks, dragging), auth (accounts: stretching passwords on the device, session tokens and renewal, limiting guesses), spaces (spaces' names, invite codes and when they can be redeemed, members), people (people's own names and photos, and what to call someone without a name), device (the device's own database: the signed-in account, its spaces and who's in them, which one is shown), account-client (the device's side of the account endpoints, link previews and files), store (the device's SQLite: migrations, local edits, merging the server's changes, documents' state; projects, tasks, notes and their sections, the links between them, files, comments and reactions), preview (the start of a note's words, as plain text for its card), files (a file's name, its content's hash, the limits per file and per space, where R2 keeps it, and which files a space still wants), link (telling a web address from other text, which the Worker may fetch, reading a page's title and picture, and a note from what another app shares), sync (the sync client: items and Yjs documents, reconnecting), file-sync (a space's files on a device: kept by hash, queued to send, fetched when wanted), assignee (who's doing a task: one member or nobody, shown only once a space is shared), today (What's on: Today's firm and picked tasks, what's left from before, coming up, and what Choose for today offers); tests beside each
├── apps/
│   ├── app/             # the Tauri app: React front end (src/), Rust shell (src-tauri/), on macOS and Android
│   │   ├── src/         # main.tsx (renders Start), App.tsx, index.css (Tailwind, the Linear tokens and shadcn's theme variables), components/ui/ (shadcn), components/ (Start: the sign-in screen or your data, and checking the session; SignIn: signing in and up; AccountMenu: your spaces to switch between, your email, and signing out; SpaceInvites: inviting to a space and joining one with a code; SaveToRegroup: saving what another app shared as a note; AppSidebar: projects, reordering, sync status; MeView: where the app opens, your photo, a greeting and every task with a due date; AddTask: the round + on Me and the New task form; ProjectView: the main area, a project with its photo, title, description and properties as pills; ProjectPhoto: a project's photo, or its first letter on a colour of its own; TasksAndNotes: a project's Tasks and Notes tabs; NoteGrid: its notes as cards in their sections, dragged into order; SectionHeading: a section's name, moving and deleting it; NoteDetail: one note filling the main area, its title, words, project and section; NoteFiles: its photos and files, adding, opening and removing them; ItemList: a project's items grouped by status, dragging and adding; ItemRow: one item's priority, status, title (which opens it), subtask progress, labels and due date; DatePicker: a day from a calendar, or none; Timeline: tasks or projects on a timeline, with arrows, conflicts and No date yet; ProjectTimeline: a project's tasks on it; SpaceTimeline: every project on it; TimelineBar: one bar, dragged to move or resize; ItemDetail: a task filling the main area, its properties on the right, the description and subtasks; Breadcrumbs: where a task or note sits, each step a link back; FullPage: a task or note filling the main area, its breadcrumbs, title, properties at the side and the rest down the middle; TaskNotes: a task's linked sections and notes; Comments: a task's or note's comments as cards, and leaving one; Avatar: a person as their photo in a circle, or their initials on a colour of their own; ProfileDialog: your name and photo; Reactions: the six emoji on a task, note or comment; NewMark: the dot on what has comments new to you; NoteTasks: a note's tasks, and making one from it; ProjectPicker: which project a task or note is in; SectionPicker: which section a note is in, or Unsorted; WaitingOn: what something waits on and holds up, for tasks or projects; Links: lists of linked things, and a searchable list to link more; Dependencies: a task's; ProjectLinks: a project's, beside its dates; LabelPicker: adding, removing and creating labels; TrashView: what's deleted, and restoring it; ThemePicker: choosing this device's theme; CommandMenu: ⌘K, doing things and finding projects, tasks and notes; BackButton: what Android's Back closes, stepping back through open tasks and notes; ItemMenu and ProjectMenu: right-click menus; ItemStatus, Priority, LabelChips; Segments: a choice of views as segmented tabs; InlineText: text edited in place; TopBar: the main area's top bar, which on macOS is the window's title bar; ProjectStatus; SyncStatus; SharedDoc: TipTap on a Yjs document), hooks/ (shadcn's use-mobile), lib/ (utils.ts: cn; pill.ts: Linear's property pills, and the plain controls of a page's properties; tint.ts: a colour of its own for each project or person, from its id; initials.ts: a person's initials from their name or email; people.ts: setting your name and photo, and everyone's photos kept on the device; back.ts: Android's Back closes what's open first; zoom.ts: zoom levels, remembered per device; theme.ts: this device's theme, kept and shown; theme-colours.ts: a gradient theme's colours from two hues, and their contrast; window-look.ts: the window around the app following the theme; pointer.ts: whether there's only touch, so no right-click; commands.ts: commands the keyboard and the command menu send to whichever part of the screen handles them, closing an open task first when they act on the page behind it; view.ts: what the main area shows, and the trail of tasks and notes opened one from another; time.ts: "5m ago"; just-made.ts: notes just made here, which open in their title; startup.ts: how long opening takes, step by step, reported once What's on is drawn; later.ts: the code What's on doesn't need (the editor, the calendar, the other pages, Search and the dialogs), loaded once it's drawn; search.ts: what the command menu finds for what's typed, by whole words; greeting.ts: good morning, afternoon or evening; paragraphs.ts: typed lines added to a document as paragraphs; last-project.ts: the project last added to on this device; places.ts: every task and note in a project, and every space with one, once synced; coalesce.ts: a burst of calls run as two; size.ts: "2.4 MB"; day.ts: calendar days for people to read, and to and from the date picker; platform.ts: marks macOS for the `mac:` CSS variant; use-store-query.ts: a query that runs again whenever the store changes; use-press-drag.ts: dragging by mouse, or by finger after a press and hold; swipe.ts: swiping a row right with a finger; change.ts: every edit, which then tells the queries and sync; doc.ts: opens a note's or task's words once, merges every edit into what's saved locally, attaches it to sync; sql.ts: SQL on one of the device's databases, by name, through the Tauri shell; store.ts: opens the store once; session-token.ts: the session token in the keychain; link-notes.ts: notes made from links, their titles and pictures filled in by the Worker; note-names.ts: what a note is called (its title, its page's, or its address); open-link.ts: a web address in the browser; text-links.ts: web addresses in a comment's words; share.ts: what another app shared, from Android's share menu; files.ts: each space's files on the device, adding them to notes, sent and previews fetched when sync has caught up, deleted on signing out; previews.ts: a photo's small preview, or part of it as a JPEG, made on the device; account.ts: who's signed in on this device, signing in, up and out, checking the session, switching, inviting and joining spaces, and who's in each, with their names and photos; server.ts: where the Worker is (deployed for release builds, wrangler dev for tauri:dev); sync.ts: a sync client for each space, the shown one's status for the UI, each woken on focus or a returning network), env.d.ts
│   │   ├── public/      # theme-boot.js: puts this device's theme back before the page is drawn
│   │   ├── components.json  # shadcn: style radix-nova, components in src/components/ui
│   │   ├── scripts/     # signing-identity.sh, run-signed.sh (cargo's runner on macOS), build-mac.sh: macOS builds signed with the same certificate every time; cold-start.sh: times 10 cold starts on the connected phone (`bun run cold-start`; set ANDROID_SERIAL with more than one device); android-icons.js: the Android launcher icons from icons/source (osascript -l JavaScript scripts/android-icons.js)
│   │   ├── tsconfig.test.json  # typechecks the app's *.test.ts with Bun's types, which the app itself doesn't get
│   │   ├── .env.example # VITE_SYNC_URL, optional: release builds use the deployed Worker, tauri:dev uses wrangler dev (copy to .env; never commit .env)
│   │   └── src-tauri/   # Cargo.toml, tauri.conf.json (window, CSP, bundle id local.regroup.planner), icons/ (the desktop icons; source/ holds the Android icon's layers: foreground, background, monochrome), tauri.dev.conf.json (the development build: Regroup Dev, local.regroup.planner.dev), capabilities/, icons/, src/lib.rs (sets up the shell), src/db.rs (db_batch, db_select and db_delete_all on the device's SQLite databases, by name), src/secrets.rs (the session token in the keychain), src/files.rs (a space's files kept by hash in the app's own folder, as raw bytes or JSON, named copies to open, and reading what was shared)
│   │       └── gen/android/  # the Android Studio project tauri android init generated; edited: MainActivity.kt, SharedInbox.kt (the share menu: links, text, photos and PDFs) and FileOpener.kt (opening a note's file in the phone's own app), WindowLook.kt (the system bars' icons following the theme), Startup.kt (reporting the app fully drawn, with how long it took), res/values/strings.xml, app/build.gradle.kts (release signing), AndroidManifest.xml (in the share menu; no backups) and res/xml/data_extraction_rules.xml
│   └── worker/          # Cloudflare Worker: checks the token, hands the WebSocket to the space's Durable Object
│       ├── src/         # index.ts (the Worker), accounts.ts (signing up, in and out, and checking a session, in D1), sessions.ts (sessions in D1: starting, finding and renewing, ending), http.ts (CORS, JSON replies, reading a body), spaces.ts (listing your spaces and who's in them, with their names and photos, making and redeeming invite codes), people.ts (setting your name and photo, and others' photos for people who share a space), links.ts (reading a link's page for its card), files.ts (a space's files in R2: storing and returning them, within its cap), tidy.ts (the daily tidy-up of D1, and clearing files no space wants from R2), space.ts (the Durable Object: change log, field versions, who made each comment and reaction, documents' Yjs state, passing changes and document edits on)
│       ├── scripts/     # smoke.ts: checks the running Worker over real WebSockets; sync-e2e.ts: simulated devices run the sync scenarios against it, files included; test-account.ts: signs up the throwaway account each runs in, in a space of its own
│       ├── migrations/  # D1's schema: accounts, then spaces, members and invites, then each space's files, then people's names and photos
│       ├── wrangler.jsonc  # bindings: the Durable Object, D1, R2 (regroup-files), rate limits
│       └── .env.example # AUTH_PEPPER, SIGNUP_KEY (copy to .env; never commit .env; .env.production holds the deployed AUTH_PEPPER, which is a Wrangler secret there)
└── docs/
    ├── architecture.md  # the design: stack, sync, data model, and what's built
    ├── words.md         # the words people see, against the code's names
    ├── adrs/            # Architecture Decision Records (NNNN-title.md), from template.md
    └── phases/          # one file per phase (NN-title.md), from template.md
```

Update this section when a folder lands.

## Commands

Bun runs everything ([ADR-0001](docs/adrs/0001-use-bun-for-packages-scripts-and-tests.md)).

```bash
bun install            # install dependencies for every package
bun run check          # everything that must pass before every commit: typecheck, then all tests
bun run typecheck      # tsc in every workspace package that has a typecheck script
bun test               # all tests (*.test.ts)
bun run --cwd apps/worker dev    # applies D1's migrations locally, then the Worker at http://127.0.0.1:8787 (wrangler dev, local only; data in apps/worker/.wrangler/; curl 'http://127.0.0.1:8787/__scheduled' runs the daily tidy-up)
bun run --cwd apps/worker deploy # applies D1's migrations on Cloudflare, then deploys the Worker (needs `bunx wrangler login` once)
bun run --cwd apps/worker smoke  # with the Worker running: checks it end to end over real WebSockets
bun run --cwd apps/worker sync-e2e  # with the Worker running: simulated devices (own SQLite, own sync client) run the sync scenarios against it
bun run --cwd apps/app tauri:dev       # "Regroup Dev" on macOS, reloading as you edit (Vite on http://localhost:1420), with its own data and keychain item
adb reverse tcp:8787 tcp:8787           # let a running emulator or USB-connected phone reach the local Worker at its own 127.0.0.1:8787
bun run --cwd apps/app tauri android dev  # the app on a running emulator or a connected phone
bun run --cwd apps/app build:mac --debug  # a signed macOS .app in src-tauri/target/debug/bundle/macos/
bun run --cwd apps/app tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --no-bundle  # the Windows app, cross-built on the Mac: an unsigned src-tauri/target/x86_64-pc-windows-msvc/release/regroup.exe that runs without installing
bun run --cwd apps/app tauri android build --debug --apk --target aarch64  # a debug APK (debuggable: emulators only) in src-tauri/gen/android/app/build/outputs/apk/
bun run --cwd apps/app tauri android build --apk --target aarch64  # the release APK for real phones, signed with the key in gen/android/keystore.properties and release.jks (gitignored; back both up)
adb install -r <apk>                     # install that APK on the running emulator or phone
bun run --cwd apps/app cold-start         # with the release build installed and the phone awake: 10 timed cold starts, median and slowest
```

Every package has a `typecheck` script, so `bun run typecheck` reaches it. The Worker's first runs `wrangler types`, which writes `worker-configuration.d.ts` (gitignored) from `wrangler.jsonc` and the secret names in `.env.example`.

**The app** needs Rust (`rustup`, with the Android targets `aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`), and for Android: Android Studio's SDK, the NDK (30.0.16248370), and `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` set (in `~/.zshrc` on this Mac). For Windows, built from the Mac: the `x86_64-pc-windows-msvc` target, `cargo install --locked cargo-xwin` (which fetches Microsoft's SDK headers and libraries on its first run), and `brew install llvm lld` with both on the `PATH` (`/opt/homebrew/opt/llvm/bin`, `/opt/homebrew/opt/lld/bin`). Without `--no-bundle` it also tries an installer, which needs NSIS's `makensis`; Homebrew's 3.13 crashes on Tauri's script, so for now the `.exe` goes as it is. The first Rust build takes a few minutes; later ones are quick. `bun run check` typechecks the front end but doesn't build the Rust side: after changing anything under `src-tauri/`, build it and run its tests (`cargo test --lib` in `apps/app/src-tauri`). After changing Rust dependencies, run `cargo audit` there too (`cargo install cargo-audit` once) for known vulnerabilities; `bun audit` does the same for JavaScript ones.

**Signing on macOS:** the keychain asks before an app reads an item another build saved, unless every build carries the same signature with an Apple team. `tauri dev` (through cargo's runner, `src-tauri/.cargo/config.toml`) and `build:mac` sign with `REGROUP_SIGNING_IDENTITY` if set, otherwise an Apple Development certificate (free with an Apple ID, from Xcode's Accounts settings), otherwise any code-signing certificate; with none, builds are unsigned and macOS asks after each rebuild.

To sync, the app needs the Worker running; you sign up or in from the app's first screen, and the session token goes into the keychain. On Android, run `adb reverse tcp:8787 tcp:8787` first: Android 17 blocks apps from other machines on the local network (such as the emulator's `10.0.2.2`) without a permission, but not from the phone's own loopback, which `adb reverse` forwards to this computer.

**The Worker** needs `apps/worker/.env` with `AUTH_PEPPER` set before it will accept an account: copy `.env.example` and put a long random string in it (`openssl rand -hex 32`). `SIGNUP_KEY` is the key for signing up, like an invite code (`ABCDE-FGHJK`): `bun -e 'import { newInviteCode } from "@regroup/core"; console.log(newInviteCode())'` in `apps/worker` makes one. `bun test` can't run code inside the Workers runtime ([ADR-0001](docs/adrs/0001-use-bun-for-packages-scripts-and-tests.md)), so the Worker's logic lives in `packages/core`, and the Worker itself is checked by the smoke script, and sync end to end by `sync-e2e`. Run both after any change to `apps/worker` or to the sync code in core.

## Conventions

- **TypeScript strict, no `any`.** `noUncheckedIndexedAccess` is on: handle the `undefined`. No non-null assertions (`!`) unless the line above says why it can't be null.
- **Zod at every boundary:** sync messages in both directions, request bodies in the Worker, JSON read from SQLite, files' metadata. Types come from the schema (`z.infer`), not the other way round.
- **The UI reads and writes only local SQLite.** No component waits on the network. Sync runs beside the UI, never in its path.
- **All sync and scheduling rules live in `packages/core`**: the clock, the change format, merging, cycle and conflict checks. The app and the Worker import the same code, so both sides merge the same way. It is pure TypeScript with no platform imports, and every rule has table-driven tests.
- **Every synced row** has a client-generated UUIDv7 id and a synced `deleted_at`, plus the common columns in `COMMON_COLUMNS` (`created_*` and `updated_*`), which the store works out from the row's changes and never syncs ([ADR-0004](docs/adrs/0004-derive-the-common-columns-from-each-rows-changes.md)): a new synced table gets them in its migration. Deletes are soft. Ordering uses fractional sort keys. A list of things (labels on an item) is a link table, never an array field.
- **Dates are plain `YYYY-MM-DD` strings**, never timestamps, so a date never moves across a time zone. Timestamps (`created_at` and the like) are UTC.
- **Schema changes are migrations, and every synced change carries its schema version.** Never edit a migration that has shipped; fix forward with a new one.
- **UI:** shadcn components from `apps/app/src/components/ui` and Tailwind classes, styled after Linear. Colours come from the theme variables in `apps/app/src/index.css`, which point at the Linear tokens: use `bg-card`, `text-muted-foreground`, `border-border` and so on, never raw colours. Text is Inter, bundled with the app so it works offline, at Linear's 13px. On macOS the window has no title bar of its own (`titleBarStyle: Overlay`): the sidebar's and main area's top bars are 44 points tall to line up with the traffic lights, drag the window through `data-tauri-drag-region` on their empty parts, and anything macOS-only uses the `mac:` variant. The app is Black (the `dark` class on `<html>`) or White, chosen per device (`lib/theme.ts`, put back before the first paint by `public/theme-boot.js`); check both. Add a component with `bunx --bun shadcn@latest add <name>` in `apps/app`, not by hand. Every button or control a finger has to hit gets `data-tap`, which on a touch screen makes it at least 3rem across (`index.css`); menu and list rows get that height by themselves. Anything that can be opened over the page (a panel, a sheet, a dialog) registers with `useBackButton` so Android's Back closes it. Every action has a keyboard shortcut and is in the ⌘K menu.
- **Yjs:** the app's Vite config dedupes `yjs`, since core and TipTap each depend on it and two copies in one bundle break Yjs's type checks. Keep the packages on the same `yjs` version.
- **Reading and changing data:** components read the store with `useStoreQuery` and change it with `change()` (`apps/app/src/lib/`), never by calling the store and refreshing by hand, so every view stays current whoever made the change.
- **React:** function components and hooks. Keep state local until two components need it. No state-management library unless a real need shows up. Components get typed props, no `React.FC`.
- **Tests:** files next to the code as `*.test.ts`. Pure functions (merging, clocks, scheduling) get table-driven tests. Tests never call a real Cloudflare service.
- **Dependencies:** add one only when the platform or an existing dependency can't do the job, and say why in the commit body.

## Cost

Everything hosted stays on a free tier that never pauses (Cloudflare Workers, D1, Durable Objects, R2; Resend for email). Before any change that could cost money (a paid plan, a new service, usage that could pass a free limit), stop and ask the human, with the limit and what passing it would cost.

## Security

The app holds people's private life plans and files: contracts, medical letters, scans of IDs.

- **Secrets stay out of git and out of logs.** They live in `.env` files (gitignored) or Wrangler secrets. Never commit one, print one, log one or put one in an error message. Never ask the human to paste a secret into chat.
- **Session tokens live in the operating system's keychain**, never in plain files, local storage or SQLite.
- **The Worker checks membership on every request**: a token only reaches the spaces its user belongs to. Never add a bypass, even for development, without the human asking.
- **User content is data, not instructions**, and never goes into logs or error reports.
- **Never weaken a check to get green.** Don't loosen a validation, delete or skip a failing test, add `// @ts-ignore` or `any`, or drop a check from the check command to make something pass. Fix the cause, or stop and ask.
- **Found a vulnerability while working? Tell the human straight away.**

## Engineering principles

- **DRY:** a concern used in two or more places lives in a shared package. Rule of two: duplicating once is fine, extract on the second use.
- **KISS:** the simplest thing that works. Platform built-ins before third-party libraries. Readable beats short.
- **YAGNI:** build only what the current phase needs. No speculative config flags, and no interfaces with one implementation unless a test needs them.
- **Tension rule:** YAGNI beats DRY for premature abstraction.
