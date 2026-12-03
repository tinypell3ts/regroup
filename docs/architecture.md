# Architecture

How Regroup is designed: the stack, how data lives and syncs, the data model and the main features. The reasons behind each choice are in [ADRs](adrs/); the rules for changing things are in [AGENTS.md](../AGENTS.md).

## Status

Nothing is built yet. Everything below is the design. As each part is built, mark it here in the same commit.

| Part | Status |
|---|---|
| Tauri app shell (`apps/app`) | Built and run on macOS, an Android 17 emulator and an Android 16 phone; built for Windows from the Mac (an unsigned `.exe`, no installer yet), not yet run there |
| Local SQLite and migrations (`packages/core/src/store.ts`, run by `apps/app/src-tauri/src/db.rs`) | Built on macOS and Android ([ADR-0003](adrs/0003-run-the-apps-sqlite-through-our-own-rusqlite-commands.md)): `project`, `item` (with project, parent, priority and sort key), `label` and `item_label`, each with the common columns; items' start and due dates and milestones, and projects' start and target dates (schema version 2); `item_dependency`, items waiting on items (schema version 3); `project_dependency`, projects waiting on projects (schema version 4); `note`, `note_section`, and tasks linked to notes (`note_item`) and to sections (`section_item`), with notes in the Bin like tasks (schema version 5); `attachment`, a note's files by their hashes (schema version 6); `comment` on tasks and notes and `reaction` on tasks, notes and comments (schema version 7); projects' photos (`image_hash`, `image_preview_hash`, schema version 8) and descriptions (a Yjs document per project) |
| Sync: hybrid logical clock (`packages/core/src/hlc.ts`) | Built |
| Sync: change format and per-field merging (`packages/core/src/change.ts`, `merge.ts`) | Built |
| Sync protocol and the server's change checks (`packages/core/src/protocol.ts`, `judge.ts`) | Built |
| Sync client (`packages/core/src/sync.ts`, started by `apps/app/src/lib/sync.ts`) | Built; syncing macOS, an Android emulator and an Android phone live, through `wrangler dev` and the deployed Worker |
| Worker and per-space Durable Object (`apps/worker`) | Built: a connection needs a session and membership of the space, and each object knows which space it is. Deployed on the Cloudflare free plan at `regroup-sync.andypkitt.workers.dev`, with D1 in Western Europe and `AUTH_PEPPER` a Wrangler secret; `wrangler dev` runs it locally |
| Accounts, spaces and invites | Built on the Worker: accounts (`apps/worker/src/accounts.ts`, rules in `packages/core/src/auth.ts`), spaces, members and invite codes (`apps/worker/src/spaces.ts`), and people's own names and photos, kept with their account and shown to whoever shares a space with them (`apps/worker/src/people.ts`, [ADR-0024](adrs/0024-keep-a-name-and-photo-with-each-account.md)), set from **Your profile…** (`components/ProfileDialog.tsx`, `lib/people.ts`), the photo cut to a 256-pixel square on the device, and everyone's photos kept on the device by hash once seen, shown in their circles (`components/Avatar.tsx`) with their names on comments, run locally with `wrangler dev`. In the app: signing up, in and out (`components/SignIn.tsx`, `components/AccountMenu.tsx`, `lib/account.ts`), the token in the keychain (`apps/app/src-tauri/src/secrets.rs`), the account and its spaces in the device database, a database per space, switching spaces with every space syncing, and making and redeeming invite codes (`components/SpaceInvites.tsx`); tried with two accounts on macOS and an Android emulator. Not yet: deployed |
| Projects and items: list view | Projects in a sidebar (`components/AppSidebar.tsx`): create, rename, reorder by dragging or ⌥↑/⌥↓, set their status. A project's items (`components/ItemList.tsx`) are grouped by status in Linear's order, with Done folded away under its heading until it's opened (remembered on the device), each row showing its status (a menu), the title, its priority only once it has one (a menu), and labels; + on a group adds items to it inline; items are reordered by dragging within a group, dragged into another group to change status, or moved with ⌥↑/⌥↓. Clicking or tapping an item opens it in the main area (`components/ItemDetail.tsx`), with breadcrumbs back to its project (`components/Breadcrumbs.tsx`), its title, description and subtasks down the middle and its properties on the right, or as pills under the title on a narrow screen (a phone, or a narrow window); the project page stays behind it as you left it. Labels are added, taken off and created from a task's page (`components/LabelPicker.tsx`). Not yet: renaming, recolouring or deleting a label |
| Timeline and dependencies | Built: tasks waiting on tasks and projects on projects, the scheduling rules in core, a project's timeline and the space's, with dragging, arrows, conflicts and moving later ones back ([ADR-0008](adrs/0008-build-our-own-timeline.md)) |
| Notes (TipTap + Yjs) | Notes, sections and their links to tasks are in the store (`packages/core/src/store.ts`); each note's and task's words are a document of their own (`apps/app/src/lib/doc.ts`, `components/SharedDoc.tsx`), kept in step whether open or not; a task's description is on its page, under its title, and a project's on its page. A project's page has Tasks and Notes tabs; notes show as cards with the start of their words (`components/NoteGrid.tsx`), in a project's sections after Unsorted (added, renamed, reordered and deleted in place), dragged into order and between sections, and open full screen, like a task, to write in, move to another project or section, or delete (`components/NoteDetail.tsx`), with breadcrumbs back to their project and section; deleted notes are in the Bin. Links pasted or dragged in make notes with their pages' titles and pictures (`lib/link-notes.ts`, the Worker's `src/links.ts`), opened in the browser from the note's page. On Android, Regroup is in the share menu as Save to notes (`MainActivity.kt` and `SharedInbox.kt` in `gen/android`, `components/SaveToRegroup.tsx`), tried on an emulator, whether the app was closed or open. A task's page lists its linked sections, each with its notes, and its linked notes (`components/TaskNotes.tsx`); a note's page lists its tasks, directly or through its section, and makes a task from it (`components/NoteTasks.tsx`). Search (⌘K) finds tasks and notes by title, as you type, and opens them in their project. |
| Themes | Each device's Black, White or a gradient of two hues, light or dark, kept in local storage and put back before the first paint by `public/theme-boot.js` (`apps/app/src/lib/theme.ts`); a gradient's colours worked out from its hues, their contrast tested (`lib/theme-colours.ts`); six ready-made pastels; chosen in the Theme picker (`components/ThemePicker.tsx`), from the account menu or Search, with Light or Dark and your own two hues on sliders, the app changing as you pick; each theme also by name in Search; Android's status and navigation bar icons follow its lightness (`WindowLook.kt`, `lib/window-look.ts`), and on the Mac the window's own look and background; checked on the Android emulator. |
| Files (on notes) | The Worker stores and returns a space's files in R2, for members only, within 25 MB a file and 2 GB a space, checked by the smoke script. On the device, files are kept by hash in the app's folder (`src-tauri/src/files.rs`), queued and sent when sync has caught up, and fetched when wanted (`packages/core/src/file-sync.ts`, `apps/app/src/lib/files.ts`), checked end to end by `sync-e2e`; photos' previews made on adding and fetched by every device. A note's page shows its photos as previews that open large, and other files as rows that open in the device's own app (a named copy in the app's cache: through Tauri's opener on the Mac, through the app's file provider on Android, `FileOpener.kt`), with Add files, Take a photo on a phone, dragging files in on the Mac, and each file's upload state (`components/NoteFiles.tsx`); a card with no link picture shows its note's first photo. Tried on the Android emulator. Save to notes takes photos and PDFs, one or several, from other apps' share menus: Android copies each into the cache's `shared` folder (`SharedInbox.kt`), the Rust shell reads them from there only, and they're added as Add files adds them, then cleared. |
| Comments and reactions (on notes and tasks), activity | Comments and reactions in the store (schema version 7), only their writer may change them (checked by the Worker); a task's and a note's page list their comments as cards, like Linear's, with who wrote them (from each space's members, kept on the device, `GET /spaces/:id/members`), shown by their initials in a circle of a colour their id always gets (`components/Avatar.tsx`), and when, links clickable, a box to leave one with a send arrow, and Edit and Delete in your own comments' menus (`components/Comments.tsx`); reactions under a task's description, a note's words and each comment, with counts and yours marked, tapping to add or take back yours (`components/Reactions.tsx`); a task's row and a note's card show a mark while it has comments from someone else this device hasn't shown you, cleared on opening (a local `seen` table). The Bin keeps things 30 days, and the daily tidy-up clears files no space wants from R2 (`apps/worker/src/tidy.ts`, each space's `wantedFiles`), checked by the smoke script. |
| What's on | Where the app opens (`components/WhatsOnView.tsx`), and **What's on** at the top of the sidebar and in Search: your photo, "Good morning", "Good afternoon" or "Good evening" with your name by this device's clock (`lib/greeting.ts`), then **Today**, what's overdue or due today and then what's been picked for today, and **Coming up**, what's due this week and later, steps and key dates too (`packages/core/src/today.ts`). In a shared space, **Everyone** or **Just me**, remembered on the device; a task opens full screen, and Back returns to What's on. Tasks whose project or parent task is in the Bin are left out. A round **+** (or C) opens **New task** (`components/AddTask.tsx`): its title, a description written into its document as paragraphs (`lib/paragraphs.ts`), whether it's for today, a due date if given, and its area or project, remembered on the device; the store adds it at the end of its project's To do (`addTask`). On a touch screen a task swiped right past a third of its row is done (`lib/swipe.ts`): mostly sideways swipes, mostly up or down scrolls, and a start at the screen's edge is Android's Back. **Choose for today** opens a sheet (`components/ChooseForToday.tsx`), the whole screen on a phone, of suggestions (left from before, Doing, due this week), then each area's and project's tasks, ticked for today with a tap; your unfinished picks from the last day you picked wait at the top as "2 from yesterday", with Keep all or Choose. Swiped left, a task coming up is picked for today, and a picked one is taken off; **Do today** is also in a task's menu, the sun on its page, Search and D, and New task starts picked for today with no due date. A task done on What's on, swiped or from its status, shows "Done · Undo" for five seconds; Undo puts back the status it had. |
| Layout, after Linear | A project's page (`components/ProjectView.tsx`): its photo, picked or dragged in and synced like a note's (`components/ProjectPhoto.tsx`), or its first letter on a colour of its own (`lib/tint.ts`); a large title; its description; its status, dates and what it waits on as pills; then Tasks and Notes as tabs. Every choice of views (Tasks / Notes, Everyone / Just me, the timeline's Weeks / Months / Year) is the same segmented tabs (`components/Segments.tsx`). The main area's top bar stays put while the page scrolls under it, and on a phone the strip behind the status bar is covered in the page's colour. Tasks and notes open full screen in the main area (`components/FullPage.tsx`), with breadcrumbs back, their properties on the right or as pills under the title on a narrow screen (a phone, or a narrow window); Back and Escape step back through what was opened to the page, as it was left. Tried on the Android emulator, at a phone's width and a Mac's. |
| Search | Not built |
| Trash | Deleting and restoring projects and items, and the Trash view (`components/TrashView.tsx`). Not yet: emptying it for good after 30 days |

The riskiest parts are proved first, in a sync spike: SQLite inside Tauri on Android, a WebSocket that reconnects after the phone sleeps, merging by per-field clock, and TipTap + Yjs over the same connection.

## Goals and constraints

- **Life projects, Linear-style.** Projects, items, statuses, priorities, labels, a list and a timeline, fast and keyboard-driven.
- **Offline-first.** The full data is on every device, and the app works the same with no connection.
- **Shared.** Several accounts (to begin with, two partners) working in the same projects, sometimes at the same time.
- **Windows, macOS and Android** from one codebase. A website may come later.
- **Free to run.** Every hosted piece is on a free tier that never pauses.

## Overview

```mermaid
flowchart TB
    subgraph device [Each device: Tauri app]
        ui[React UI<br/>Tailwind + shadcn] <--> sqlite[(Local SQLite<br/>full copy of each space)]
        ui <--> files[(Local files folder<br/>named by hash)]
        sqlite <--> syncer[Sync client<br/>outbox, clock, merge]
        editor[TipTap + Yjs] <--> syncer
    end
    subgraph cf [Cloudflare, free tier]
        worker[Worker<br/>auth, routing, upload URLs]
        d1[(D1<br/>users, sessions, spaces,<br/>members, invites)]
        do[Durable Object per space<br/>SQLite master copy,<br/>change log, Yjs docs]
        r2[(R2<br/>files)]
        worker --> d1
        worker --> do
        worker --> r2
    end
    syncer <-->|WebSocket while online| worker
    files <-->|HTTPS, signed URLs| r2
```

- **The UI only ever reads and writes the local SQLite.** It never waits on the network.
- **The server is a meeting point.** Each space has one Durable Object that holds the master copy and passes changes between devices. If it's unreachable, devices keep working and catch up later.

## Stack

| Concern | Choice |
|---|---|
| App shell | Tauri 2 on Windows, macOS and Android |
| UI | React + TypeScript, Tailwind, shadcn, styled after Linear (dark by default, light too, ⌘K menu, keyboard shortcuts) |
| Local data | SQLite on each device, full-text search with FTS5 |
| Documents | TipTap with its Collaboration extension (Yjs) |
| Timeline | Our own: the layout pure and tested in core, drawn with Tailwind, arrows in SVG ([ADR-0008](adrs/0008-build-our-own-timeline.md)) |
| Server | Cloudflare Worker, D1, one Durable Object per space, R2 |
| Accounts | Our own on the Worker, in D1: email and password, stretched on the device ([ADR-0005](adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md)) |
| Email | None yet: password reset and codes by email come later |
| Distribution | Unsigned installers and APK, Tauri's updater with GitHub Releases |

If Tauri on Android falls short in the spike, the fallback is Electron on desktop and Capacitor on Android, with the same React code.

## Accounts and spaces

- **One account per person**, with email and password, kept in D1 by our own code on the Worker ([ADR-0005](adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md)). There's no password reset yet: a forgotten password is reset by hand from the Cloudflare dashboard.
- **The password never leaves the device.** Hashing a password properly takes far more than the 10ms of CPU the Workers free plan allows a request, so the device does the slow part: PBKDF2-SHA256, 600,000 rounds, salted with `regroup:` and the email (trimmed and lowercased), to a 32-byte key (`packages/core/src/auth.ts`). The Worker keeps only an HMAC-SHA256 of that key under a secret of its own (`AUTH_PEPPER`), which takes microseconds, and compares in constant time.
- **A session** is a random 32-byte token, handed to the device once and kept in D1 only as its SHA-256 hash. It lasts 90 days from when it was last used, renewed at most once a day. Signing out deletes it.
- **A daily tidy-up** (`apps/worker/src/tidy.ts`, a cron trigger at 03:17 UTC) deletes expired sessions, counts of wrong passwords whose window has ended, and invites that expired more than 30 days ago.
- **HTTPS only:** the Worker refuses plain HTTP (except from this computer to `wrangler dev`), and every answer but the WebSocket handshake carries `Strict-Transport-Security`, `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`.
- **Requests are rate-limited** per IP address, per minute, with Cloudflare's rate-limiting binding (`apps/worker/wrangler.jsonc`): 20 sign-ups, 30 sign-ins and 120 other requests. More gets 429 with `Retry-After: 60`. The counts are per Cloudflare location and approximate; they blunt guessing and flooding from one address, but can't stop many addresses using up the free plan's daily requests.
- **Guessing is limited:** after 10 wrong passwords for an email within 15 minutes, signing in to it is refused until the 15 minutes are up. A wrong email and a wrong password get the same answer.
- **The endpoints** take and give JSON, checked with Zod (`packages/core/src/auth.ts`): `POST /auth/sign-up` and `POST /auth/sign-in` (`{ email, key }`, the key as base64) answer `{ token, user }`; `GET /auth/session` and `POST /auth/sign-out` take the token as `Authorization: Bearer`. They answer the app's own origins for CORS.
- A **space** is a group of projects shared by its members. A user can be in several spaces (for example "Us" and "Me"). Every project belongs to exactly one space, and **every member of a space can see and edit everything in it**. There are no per-project permissions.
- **Signing up needs the sign-up key** ([ADR-0007](adrs/0007-require-a-shared-sign-up-key.md)): one key, a Worker secret (`SIGNUP_KEY`) in the form of an invite code, shared with whoever may make an account. It's compared in constant time after the same forgiving normalising as invite codes; with no key set, signing up is closed. Changing the secret stops the old key working for new sign-ups only.
- **Signing up makes your first space** ("My space", unless the sign-up names it).
- You join a space with an **invite code** from an existing member (`packages/core/src/spaces.ts`): ten characters of Crockford's base 32, shown as `ABCDE-FGHJK`, so it can be read aloud and typed on a phone; case, spaces and dashes don't matter, and O, I and L read as 0, 1 and 1. A code works once, within 7 days, and D1 keeps only its SHA-256. Redeeming takes the code and adds the member in one transaction, so two people can't both use one code.
- **The endpoints** (`apps/worker/src/spaces.ts`), each needing a session: `GET /spaces` lists yours; `POST /spaces/<id>/invites` makes a code, for a member of that space only; `POST /invites/redeem` (`{ code }`) joins its space.
- **The app starts** from what the device keeps (`components/Start.tsx`): with an account in the device database and a token in the keychain, it opens the chosen space (or the first) at once, connection or not; otherwise it shows the sign-in screen (`components/SignIn.tsx`), which signs up (naming your first space, if you like) or in. Signing in saves the token, the account and its spaces, then starts the app again. Someone else signing in on the device starts with none of the last account's databases.
- **Once online, it checks the session** (which renews it) and refreshes the list of spaces. If the session has ended, the token is forgotten and the sign-in screen asks you to sign in again, with your email filled in; the device's data stays. Not reaching the server never signs you out.
- **Inviting and joining:** the account menu and ⌘K have Invite to … (the space on screen), which shows a new code to copy, saying when it stops working, and Join a space…, which takes a code, joins its space and opens it.
- **Switching spaces:** the account menu lists your spaces, with a tick on the one shown, and ⌘K has Switch to … for each of the others. The choice is kept on the device, and the app starts again in that space. Every space you're in syncs, the ones not on screen in the background, so each is up to date when you switch to it.
- **Signing out** is in the account menu at the foot of the sidebar (your space and email) and in ⌘K, and always asks first, warning if any changes haven't reached the server. It ends the session on the server if it can (if not, the session expires by itself), forgets the token, and deletes every database on the device.
- **The device asks for a password of at least 8 characters** when signing up, since the server never sees it.
- **Signing in happens once, online.** The device keeps a long-lived session token in the operating system's keychain, renewed on every sync. The Tauri shell holds it through `keyring-core`: in the login keychain on macOS, and on Android in the app's private preferences, encrypted with an AES key that never leaves the Android Keystore; on Windows, in Credential Manager. It's never in SQLite or the web view's storage. Offline, the app doesn't check auth at all. If a token expires after a long time offline, you sign in again; nothing local is lost.
- The Worker checks the token and the user's membership on every request, then connects it to that space's Durable Object.

## Data model

Every synced table also has a synced `deleted_at`, and `created_at`, `created_by`, `updated_at` and `updated_by`, which aren't synced: each device works them out from the row's changes, `created_*` from the earliest and `updated_*` from the latest, keeping the readings they came from in `created_hlc` and `updated_hlc` ([ADR-0004](adrs/0004-derive-the-common-columns-from-each-rows-changes.md)). Ids are UUIDv7, generated on the device, so something made offline already has its permanent id. Deletes are soft. `sort_key` is a fractional index (`packages/core/src/sortkey.ts`): a base-62 fraction written as text, so keys sort as plain text and there's always one between any two. Moving a row is one change to its key. Two devices can pick the same key in the same gap while offline; rows with the same key are ordered by id, so every device still shows the same order, and placing a row between two rows that share a key gives those rows new keys too, so it lands exactly where it was put.

```
-- D1 (server only)
user           id, email, key_hash, created_at
session        token_hash, user_id, created_at, expires_at, renewed_at
sign_in_failure  email, failures, first_at          -- for limiting guesses
space          id, name, created_at
member         space_id, user_id, joined_at
invite         code_hash, space_id, created_by, created_at, expires_at, used_by, used_at

-- Synced, one copy per space (Durable Object and every member's device)
project        id, space_id, title, kind (area or project), status, lead_id,
               start_date, target_date, sort_key    -- an area keeps but doesn't use status, dates and links
project_dependency  id, blocker_project_id, blocked_project_id

item           id, project_id, parent_item_id,      -- one level of subtasks
               title, status, priority, assignee_id,   -- one member or none (anyone); not on steps
               start_date, due_date, is_milestone, sort_key, completed_at
                                                    -- its description: a Yjs document named by its id
item_dependency     id, blocker_item_id, blocked_item_id   -- finish → start
today_pick     id, item_id, day                      -- a task someone (created_by) picked to do that day

label          id, space_id, name, color
item_label     id, item_id, label_id

note_section   id, project_id, name, sort_key
note           id, project_id (null only from before every note had a project), section_id (null: unsorted), title, link_url,
               link_title, link_image, sort_key   -- its words: a Yjs document named by its id
note_item      id, note_id, item_id                 -- a note linked to a task
section_item   id, section_id, item_id              -- a whole section linked to a task

attachment     id, note_id, file_hash, name, mime, size, preview_hash, sort_key   -- a file on a note, by its content's SHA-256

comment        id, owner_type (item|note), owner_id, body          -- its writer and time from its changes
reaction       id, owner_type (item|note|comment), owner_id, emoji -- one of six; one each per person

-- Local only (each device)
field_version  tbl, row_id, field, hlc: the clock reading of each field's current value
outbox         id, change (JSON), refused: changes not yet acknowledged by the server
meta           key, value: the device id, its clock, and the last sequence number of the server's log it has
file_cache     which files are downloaded, pinned, last opened
```

### Statuses, priorities and labels

What people see is in everyday words ([words.md](words.md)); the stored values are the code's.

| Item status (on screen) | Stored | Category |
|---|---|---|
| Someday | `backlog` | not started |
| To do | `todo` | not started |
| Doing | `in_progress` | started |
| Done | `done` | finished |

- **There's no cancelled** ([ADR-0009](adrs/0009-drop-the-cancelled-status.md)): something you won't do is deleted, to the Bin. An item or project stored as `cancelled`, from before, or from a device on an older version, shows as done (`shownItemStatus`, `shownProjectStatus`) and counts as finished.
- The list is fixed for now. Each status has a category, so custom statuses can be added later without a migration.
- **Waiting isn't a status.** An item is waiting (blocked) while any item it depends on isn't done. It's worked out, never set by hand.
- **Project status:** Planned, Underway (`in_progress`), Paused, Done (`completed`).
- **Priority:** None, Urgent, High, Medium, Low, stored as 0 to 4.
- **Labels** have a name and colour, belong to a space, and link to items through `item_label`, so two people adding different labels offline both keep theirs. Two people adding the *same* label offline make two link rows, which read as one; taking a label off deletes every row linking them.
- **Dependencies between items** are rows of `item_dependency` (blocker, blocked), a link table like `item_label`: the same link made on two devices offline reads as one, and removing it removes every row for the pair. A link that would make a loop is refused when it's made; one that two devices make between them offline is flagged. A link to a deleted item disappears with it and comes back if it's restored.
- **Subtasks** are one level: `createSubtask` refuses a parent that is itself a subtask, and a subtask is in its parent's project.

### Dates

Dates (`start_date`, `due_date`, `target_date`) are **plain `YYYY-MM-DD` strings**, with no time and no time zone, so a date entered late at night never shows as the next day on another device. Timestamps such as `created_at` are UTC.

## Sync

### Changes

Every edit becomes one change per field (`Change` in `packages/core/src/change.ts`, a Zod schema):

```
{ id, spaceId, table, rowId, field, value,
  hlc, userId, schemaVersion }
```

- Creating a row is one change per field, and deleting it is a change to its `deleted_at`, so there's only one kind of change.
- A `value` is text (at most 100,000 characters, checked on the device before it's saved and by the server), a number, a boolean or null. Dates are `YYYY-MM-DD` text. Lists are link tables, and documents sync as Yjs updates, so neither is ever a field value.
- There's no separate device id: the clock reading's node is the device that made the change.

- `hlc` is a **hybrid logical clock** timestamp: wall-clock time plus a counter. An edit made after a device has seen another edit always orders after it, even if its clock is behind. Between edits made without seeing each other, the device clocks decide, so a clock running well ahead can win over an edit made later in real time.
- A reading is wall-clock milliseconds, a counter (0 to 65535) and the device id. Readings are stored as fixed-width text (`001764460800000:001a:<device id>`), which sorts in clock order in JavaScript and in SQLite alike.
- **The server refuses changes stamped more than an hour ahead of its own clock** ([ADR-0002](adrs/0002-refuse-changes-stamped-far-ahead-of-the-server.md)). Without that, one device with a clock set wrong would drag every device's clock forward with it for good. Its changes stay in its outbox and the app tells you to fix the device's clock; once it's fixed, they're stamped again and sent.
- The change is written to local SQLite and the `outbox` in one transaction, so an edit survives the app being killed.
- **Merging is per field, last write wins by `hlc`** (`packages/core/src/merge.ts`). If you change an item's title and your partner changes its due date, both survive. If you both change the title, the later one wins on every device. A change with the same reading as the field's current one is the same change arriving again, and changes nothing, so changes can arrive in any order, late or twice, and every device ends up with the same rows.
- The same merge code (`packages/core`) runs on the devices and in the Durable Object.

### On the device

The device's SQLite (`packages/core/src/store.ts`, [ADR-0003](adrs/0003-run-the-apps-sqlite-through-our-own-rusqlite-commands.md)) holds the rows, each field's clock reading, the outbox and the `meta` values above. Its schema comes from numbered migrations, tracked in SQLite's `user_version`; a migration that has shipped is never edited.

- **A local edit** ticks the device's clock, makes one change per field, and in one transaction writes the row, the fields' readings, the outbox entries and the clock. If any of it fails, none of it happens.
- **Changes from the server** go through the same SQL: a field's reading moves only to a later one, and its value changes only if this change now owns it. Encoded readings compare as text in clock order, so SQLite applies the same rule as `merge.ts`. The device's clock moves past each reading it sees, and its place in the server's log is saved in the same transaction.
- A change to a table or field this version doesn't know is skipped, but still counts towards the device's place in the log. Only names in `SYNCED_FIELDS` ever go into SQL. So once the app is updated to a newer schema, the device reads the server's whole log again on its next sync, to pick up what it skipped; it records the version it last read the log under (`log_read_under` in `meta`), and merging what it already has changes nothing ([ADR-0029](adrs/0029-read-the-whole-log-again-after-an-update.md)).
- **Opening fast:** the app opens on What's on, so the code What's on doesn't use loads apart from it: the editor (TipTap and ProseMirror), the calendar and the other pages each load the first time they're shown, Search and the dialogs once the app has opened, and all of them in the background once What's on is drawn (`lib/later.ts`). On Android the splash screen stays up until What's on (or the sign-in screen) is ready to show, two seconds at most, so it goes straight from the splash to the page, with no black screen while the page loads (`Startup.kt`). Syncing waits until What's on is drawn (or three seconds, on the sign-in screen), so its reads and writes don't slow the first draw (`whenOpened`). How long opening takes is timed step by step (`lib/startup.ts`), reported to Android's `reportFullyDrawn()` (`Startup.kt`), and measured over 10 cold starts by `bun run --cwd apps/app cold-start` ([phase 16](phases/16-faster-cold-start.md)).
- **Release builds sync with the deployed Worker** (`wss://regroup-sync.andypkitt.workers.dev`), and the content security policy allows it; `tauri:dev` uses `wrangler dev`, and `VITE_SYNC_URL` overrides both (`apps/app/src/lib/server.ts`).
- **Real phones get the release build:** signed with the project's own key (kept out of git), not debuggable, so neither USB debugging nor a computer it trusts can read its files or open its web view, and plain HTTP is off. The app's data is excluded from Android's cloud backups and device-to-device transfers; a new phone syncs from the server. Debug builds are for emulators.
- **A development build is a different app** from a release build (`tauri.dev.conf.json`: Regroup Dev, `local.regroup.planner.dev`), with its own data folder and its own keychain item, which is named by the app's identifier. On one Mac, developing against the local Worker never touches the real account's data or session.
- The Tauri shell runs the SQL with SQLite bundled, on one `rusqlite` connection per database, each in write-ahead-log mode, so a committed edit survives the app being killed. Each space has its own database, `databases/<space id>.db` in the app's data folder ([ADR-0006](adrs/0006-keep-one-database-per-space-on-each-device.md)); the front end names the one it means, and a name is only ever lowercase letters, digits and dashes.

### Online

Each device keeps a **WebSocket** to the Durable Object of each space it's in (with hibernation, so an idle connection costs nothing).

1. An edit is saved locally and the UI updates straight away.
2. The device sends the change. The Durable Object merges it into the master copy, gives it the next sequence number in its change log, and acknowledges it; the device removes it from the `outbox`.
3. The Durable Object sends it to every other connected device, which merges it into its own SQLite.

**The connection** is `wss://…/spaces/<space id>/sync`. A browser's WebSocket can't set an Authorization header, so the device sends two subprotocols: `regroup.v1`, then its token. The Worker looks the token up as a session (renewing it if it's due) and checks that its user is a member of the space: no live session is refused with 401, and someone who isn't a member with 403. Then it hands the connection to that space's Durable Object, with the space's id in a header it sets itself, and the object answers with `regroup.v1`. The object keeps that id the first time and judges every change against it, so a change for another space is refused. The Worker also tells it whose connection it is (the user and the session token's hash), which it keeps with the connection. Before taking an edit (a push or a document update) it checks again that the session is live and its user still a member, if the last check is more than 30 seconds old, and every 5 minutes while anyone's connected an alarm sweeps every connection the same way; a connection that fails is closed with code 4001, so signing out, a session expiring or leaving a space ends it.

**The messages** are JSON, checked with Zod on both sides (`packages/core/src/protocol.ts`), at most 500 changes each:

| From | Message | Meaning |
|---|---|---|
| Device | `push { changes }` | Changes from the outbox |
| Device | `pull { after }` | Every change logged after sequence number `after` |
| Device | `ping` (plain text) | Keeps the connection open; answered with `pong` without waking the Durable Object |
| Server | `ack { accepted, refused }` | What became of each pushed change, by id; a refusal carries its reason |
| Server | `changes { changes }` | Logged changes with their sequence numbers: a reply to a pull, or another device's new changes |
| Server | `caught_up { upTo }` | The end of a reply to a pull |
| Server | `error { message }` | A message it couldn't read |

**What the server does with each pushed change** is decided by `judge` (`packages/core/src/judge.ts`):

- **Refused**, and left in the device's outbox: a change for another space, a change claiming another user than the connection's, a change to someone else's comment or reaction (the space remembers who made each, from its first change, in `row_owner`; [ADR-0021](adrs/0021-let-only-a-comments-writer-change-it.md)), a schema version too old or too new, or a clock reading more than an hour ahead or unreadable.
- **Acknowledged again**, and nothing else: a change already in the log.
- **Logged and passed on**: anything else. It replaces the field's current value only if its clock reading is later. A change that loses is still logged, since every device applies the same rule and ignores it too.

**The Durable Object's SQLite** has four tables: `meta` (which space it is), `change_log` (sequence number, change id, the change as JSON), `field_version` (each field's current value and the clock reading that set it) and `doc_state` (each document's Yjs state, every update merged in).

### Offline and reconnecting

The sync client (`packages/core/src/sync.ts`) runs beside the UI and never blocks it.

- Edits queue in the `outbox`.
- **On connecting**, the device asks for every change after the last sequence number it saw (`pull`), then sends its outbox (`push`). Once it's `caught_up` and every change it sent is acknowledged, it shows **Up to date**. The same merge rules apply to everything that arrives.
- **While connected**, local edits are sent as they're made, and changes sent but not yet acknowledged aren't sent again. Messages are handled one at a time, in order.
- **A lost connection** is retried after 1 second, then 2, 4 and so on up to 30, with jitter so devices don't all retry at once. Coming back to the foreground, the window regaining focus or the network returning reconnects at once and starts the backoff again.
- **A connection that dies without closing**, as phones' do after sleeping, is caught by a `ping` every 20 seconds: one silent for 45 seconds is dropped and replaced. Anything sent on it but not acknowledged goes again; the server ignores duplicates.
- **Work offline**, in the account menu, stops the client until **Go back online**: edits keep saving locally and queue in the outbox.
- The status is one of **Offline: saved on this device** (stopped), **Connecting…**, **Saving…** and **Up to date**.

### Conflicts

| Situation | Result |
|---|---|
| Different items, or different fields of one item | Both kept |
| Same field of the same item | The later edit (by `hlc`) wins everywhere |
| Same document | Yjs merges both edits, character by character |
| One deletes an item the other is editing | Soft-deleted, the edit kept; it can be restored from Trash |
| Two dependency links that together make a loop | Kept, and flagged for someone to fix |
| Files | Never conflict: each is named by its hash and never changes |

### New devices, compaction and schema versions

- A new device downloads a **snapshot** of the space's current rows, then the changes after it.
- The Durable Object **compacts** its change log periodically, keeping the current rows and recent changes. How much recent history it keeps (and so how far back activity goes) is still to decide.
- Every change carries its **schema version**. The Durable Object refuses changes from a version too old to read, and the device asks you to update. Each device runs its own SQLite migrations when it updates.

## Notes

A project holds two kinds of thing: tasks, and **notes**, everything kept that isn't something to do ([ADR-0010](adrs/0010-keep-everything-that-isnt-a-task-as-a-note.md)).

- **A note is a card** with a title and any mix of words (from a line to a long document, in **TipTap**), a link (shown with its page's title and picture, which the Worker fetches, since the web view can't read other sites) and, later, photos and files.
- **A note belongs to a project**, as every task does, and is shared with everyone in the space. A task or note in no project (the old Inbox, or an older version's) goes to the Bin, and comes back in the space's first project if restored; a space always has an area or project, starting with the area **Everyday**, whose id every device works out from the space's, and its last can't be deleted ([ADR-0025](adrs/0025-put-every-task-and-note-in-a-project.md)). An **area** is a project with `kind` set to `area`: kept up with and never finished, so it shows no status, dates or links ([ADR-0026](adrs/0026-keep-areas-and-projects-in-one-table.md)).
- **A project's notes are sorted into sections** ([ADR-0011](adrs/0011-sort-notes-into-sections.md)), such as Dresses and outfits or Planning permission: a note is in one, or **Unsorted**. Sections are for notes only; tasks stay grouped by status.
- **Notes and tasks connect** through links: a task links to single notes (`note_item`) and to whole sections (`section_item`, [ADR-0012](adrs/0012-link-tasks-to-sections-as-well-as-notes.md)), showing whatever notes a section holds now; a note shows its tasks; and a note can be turned into a task, linked to it. Making a task puts it to do, at the end of the note's project (or the Inbox). A deleted note goes to the Bin, and its links come back with it.
- **A task has a description** ([ADR-0013](adrs/0013-give-tasks-a-description.md)), written and synced exactly as a note's words are, under the title on its page.
- **Saving from anywhere:** on a phone, Regroup is in the share menu as **Save to notes**, so a link, text, or photos and PDFs (one or several) from another app become a note in a couple of taps: a small screen to change the title and pick the project (starting on the one last added to on the device, as Me's New task does) and section. Android keeps what was shared until the page takes it, once, through a JavaScript bridge (`window.RegroupShare`), added before the page loads, and an open page is told with a `regroup-shared` event. How a share becomes a note (a link alone, a link with its page's title, a link inside a few words, or text as the note's words) is pure, in `packages/core/src/link.ts`.

### Links

- **A link pasted or dragged in** on a project's page (or pasted as a new note's title) becomes a note at once, with `link_url`. The device then asks the Worker for the page's title and picture (`POST /spaces/:id/link-preview`), and saves them as `link_title` and `link_image`, which sync like any field. Offline, or for a page that won't say, the card shows the address.
- **The Worker reads the page** only for a member of the space, 30 times a minute per account on top of the limit per address. It fetches only public `http` and `https` addresses (not this machine, a private network or a cloud's metadata address), re-checks each of up to three redirects, gives up after five seconds, reads only the first 256 KB of an HTML page and keeps nothing. The rules for reading a page (Open Graph, then Twitter's tags, then `<title>`) and for which addresses may be fetched are pure, in `packages/core/src/link.ts`.
- **Pictures load straight from their sites** ([ADR-0014](adrs/0014-show-link-pictures-straight-from-their-sites.md)), without a referrer: the content security policy allows `https:` images. A note's page opens its link in the browser, through Tauri's opener plugin, which may open only `http` and `https` addresses.

### A note's words, and a task's description

- A note's words, and a task's description, are each a **Yjs** document named by the note's or task's id, synced through the same Durable Object, so two people editing at once merge live, and edits made offline merge on reconnect.
- The Yjs state is kept whole: in `doc_state` in the device's SQLite (as base64 text) and in the Durable Object's (as a blob).
- **Syncing a document** needs no outbox. On every connection, once caught up, the device sends `doc_sync` for every note and task that isn't deleted, open or not, with what it has (a Yjs state vector); the server replies with what the device is missing and its own state vector, and the device sends back a `doc_update` with whatever the server is missing, which carries edits made offline. While connected, each edit goes as a `doc_update`, which the server merges into its copy and passes to the other devices; edits that came from the server aren't sent back. A document that isn't open is swapped straight from the device's SQLite, so words written offline in a note since closed still go, and other people's words are there to read offline. The device saves every edit by merging it into what's saved, one at a time, so the editor and sync never overwrite each other.
- The server merges and diffs updates with Yjs's update functions, without building the document. It refuses an update that would make a document's whole state larger than 1.9 MB, which is what fits in one row of a Durable Object's storage.

## Files

- Files are attached to notes ([ADR-0010](adrs/0010-keep-everything-that-isnt-a-task-as-a-note.md)), and so to the tasks a note is linked to. Each file is stored by the **SHA-256 hash of its content**, locally and in **R2**, so it never conflicts and is uploaded only once.
- Files go up and come down **through the Worker** (`PUT` and `GET /spaces/:id/files/:hash`, `apps/worker/src/files.ts`), which checks the session and membership, and streams them to and from R2 without reading them; R2 itself refuses content that doesn't match the hash it's stored under ([ADR-0017](adrs/0017-stream-files-through-the-worker-and-let-r2-check-them.md)). Each space may hold 2 GB and each file 25 MB ([ADR-0015](adrs/0015-keep-files-in-r2-capped-per-space.md)), counted from the sizes D1 keeps in `file`; the same file in a space is stored and counted once.
- **On a device**, files are kept in the app's own folder (`files/<space>/<hash>`), through the Rust shell, which takes raw bytes where the bridge carries them (the Mac) and a list of numbers where it carries only JSON (Android). A file added is kept there at once and queued in the store's local `file_upload` table; the queue is sent, oldest first, whenever the space's sync has caught up, and offline it waits. A file the server refuses for good (too big, a full space) is kept with the reason, and doesn't hold up the rest. Signing out deletes every file with the databases.
- **A project's photo** is kept the same way ([ADR-0023](adrs/0023-give-projects-a-photo-and-a-description.md)), named on the project by its hash and its preview's, and wanted by the tidy-up while the project is.
- **Every device syncs the metadata and photos' previews.** Adding a photo makes its preview on the device (`apps/app/src/lib/previews.ts`): a JPEG the same shape, at most 480 pixels on its longer side, turned the right way up, queued before the photo so other devices see it sooner. A photo the web view can't read (HEIC on Android) gets none. Whenever a space's sync catches up, the device fetches every live note's previews it hasn't got, so they show offline. The full file downloads the first time it's opened, its hash checked, and stays.
- **The Bin keeps what's deleted for 30 days** ([ADR-0022](adrs/0022-keep-the-bin-for-30-days.md)), then lets it go. **The daily tidy-up clears files** a space no longer wants from R2 and D1: it asks each space's Durable Object (`wantedFiles`, worked out from its attachments' and notes' fields by core's pure rule), and clears any file not on a live note or something deleted in the last 30 days, and stored over 30 days ago, so a note still on its way can't lose its file. A space with no history keeps everything.

## Themes

- **A theme belongs to a device** ([ADR-0020](adrs/0020-tint-the-page-with-the-themes-colour.md), which replaced ADR-0019 and [ADR-0018](adrs/0018-theme-each-device-from-two-colours.md)): Black (the `dark` class on `<html>`, the dark tokens) or White (the light tokens), kept in local storage. What the page needs for it is kept beside it, and `public/theme-boot.js`, a plain script in the page's `<head>` (the content security policy allows no inline script), puts it back before the first paint, so another theme never flashes first.
- **A gradient theme is two hues, light or dark.** Every colour it sets is worked out from them in OKLCH, where lightness looks the same across hues, by holding lightness and colourfulness to fixed ranges: light themes pale with near-black text, dark ones deep with near-white text (`apps/app/src/lib/theme-colours.ts`). The tests convert each to screen colours and check contrast: text and muted text at least 4.5:1 and secondary text 3:1 on the gradient's ends, the page and every surface, and a button's text on the accent, for every ready-made theme and a sweep of hue pairs.
- **The gradient colours the sidebar and the title bars** ([ADR-0019](adrs/0019-colour-the-sidebar-and-title-bars-only.md)): the `gradient` class on `<html>` paints `--app-gradient` on the page behind the sidebar and on every `data-title-bar` (the main area's top bar), fixed to the window so it runs on unbroken. The main area is a very light (or very dark) tint of the theme's colour, its hue taken from where the main area sits along the gradient ([ADR-0020](adrs/0020-tint-the-page-with-the-themes-colour.md)), with cards, menus and dialogs on solid surfaces a shade deeper. Six ready-made pastels: Peach, Rose, Lavender, Sky, Mint and Lemon, each light or dark.
- Every colour comes from the tokens in `index.css`, in their light and dark sets; `color-scheme` follows, so scrollbars and form controls match.
- **The window around the app follows**: on Android, the status and navigation bar icons are dark on a light theme and light on a dark one, set through a small bridge (`WindowLook.kt`) that the early script calls before the first paint and the theme calls on every change; on the Mac, the window's own light or dark look and its background colour, so resizing never shows a strip of the old colour.

## Projects and items on screen

- **Who's doing it:** in a space shared with someone else, a task is one member's or nobody's (Anyone): chosen on its page, from Give to… in its menu or Search, or with A, and shown as their photo at the end of its row. A step belongs to its task's person. In a space with only you, none of it shows ([ADR-0027](adrs/0027-give-each-task-one-person-or-nobody.md)).
- **The sidebar** lists **Areas** above **Projects**, each in its own order, an area with an icon of its own and a project with its status icon; each heading's **+** asks for a new one's name. An area's page has no status, dates, waiting on or timeline, and the space timeline leaves areas out; either turns into the other from its menu or Search. Every task and note is in an area or project; there's no Inbox.
- **A project's items** are grouped by status: Doing, To do, Someday, Done. Empty groups are hidden, except Todo, so there's always somewhere to add. Items without a status sit with the backlog.
- **Rows open items.** An item's title is edited on its page, not in the row, so a tap on a phone opens it. The row's status is a menu, and so is its priority once it has one (a row with none starts with its status, so titles line up), and it shows how many of its subtasks are finished (done or cancelled) out of how many.
- **A task's page** shows where the item is in breadcrumbs (its project, and its parent if it's a subtask, each a link back), its title edited in place, its status, priority and labels, and, for an item that isn't itself a subtask, its subtasks with a field to add more. Escape closes it, except in a field, where Escape undoes the typing. Switching project closes it, and so does a shortcut for the page behind it (C, N, S, 1, 2, V), which then acts there.
- **Dates:** a task's page has its Start and Due dates, picked from a calendar (weeks start on Monday) or cleared, and a Key date toggle: a key date (a milestone, in the code) is a single day, its due date, so it has no start. A start can't be after the due date, nor the due date before the start. A row shows the due date, short ("26 Nov", with the year if it isn't this year), and a diamond for a milestone, in red once it's past and the item isn't done or cancelled. A project's Start and Finish by dates are a pill under its title. Today is the device's own calendar day (`packages/core/src/dates.ts`).
- **Dependencies** are on a task's page (`components/Dependencies.tsx`): **Waiting on** (what the task waits on) and **Holding up** (what waits on it), each item opening on a tap and removable, with a searchable picker of the space's items that can be linked: not the item itself, not one linked already, and not one that would make a loop. An item from another project shows its project's name. A waiting task says so beside Waiting on, and shows a red mark in its row; an item caught in a loop that arrived through sync shows the same mark and a warning on its page.
- **Labels** are picked on a task's page from a searchable list of every label in the space: a tick shows the item has it, and picking it again takes it off. Typing a name no label has offers to create one, in the next of Linear's eight label colours unless you pick another.
- **Deleting** a project (its ⋯ menu) or an item (its page) moves it to **Bin**, in the sidebar with a count. Bin lists each thing once, most recently deleted first, with where it was and when, and **Restore** brings it back with what was inside it. If the project you're looking at is deleted, here or on another device, the first project shows instead.
- **The keyboard:** ⌘K (Ctrl+K on Windows and Android) opens the command menu from anywhere: New item, New project, and Me, every project, the timeline and the Bin to go to. The sidebar's search button opens it by touch. It finds whatever has every typed word in it, rather than letters scattered about (`lib/search.ts`), offers adding notes and sections, and switching tabs or to the timeline, only on a project's page, and on a phone opens near the top, clear of the keyboard, without the shortcut letters. When you're not typing, C adds an item to Todo, V switches between a project's list and timeline, ↑ and ↓ move through the items (Enter opens the one with focus), and Escape steps back from an open task or note, one at a time, to the page it was opened from, scrolled where you left it with the focus on what you opened; Android's Back does the same. ⌘B (from shadcn's Sidebar) shows and hides the sidebar.
- **Right-click** (on Windows and macOS, and wherever there's a mouse) opens Linear-style menus. On an item: Open, Status, Priority, Labels (ticking several without the menu closing), Project (moving it, with its subtasks, to the end of another project's list; not offered for a subtask) and Delete. On a project in the sidebar: Status and Delete project. On a touch screen with no mouse, pressing and holding drags instead, so there's no menu.
- **Zoom:** ⌘+ and ⌘− (Ctrl on Windows and Android) make the interface larger or smaller in steps from 80% to 160%, and ⌘0 goes back to actual size; the command menu has them too, for touch. Everything is sized from the root's size (13px with a mouse, the system's text size on a touch screen), so zoom changes that one size (`apps/app/src/lib/zoom.ts`); the macOS top bars stay 44 points, in line with the traffic lights. Each device remembers its own size, in the web view's local storage.
- **On a phone:** the sidebar slides in from the menu button, a task or note fills the screen, as on the Mac, and every action works by touch: dragging is a press and hold, and a press and hold on a task let go without moving opens its menu, as a right-click does on the Mac, an item moves to another project from its page's Project row, and the command menu (from the sidebar's search button) holds New item, New project, zoom and every place to go. On a touch screen the text is the system's own size, which follows Android's font size setting, rather than Linear's 13px, and every control and menu row is at least 3rem tall, so it suits a finger. Android's Back closes whatever is open on top (a menu, list or popover, the command menu, an open task or note, the sidebar), then goes from any other page to What's on, and leaves the app only from What's on with nothing open. Every shadcn menu, popover and list closes on Back by itself (`useClosesOnBack` in `lib/back.ts`). A finger opens a menu on a tap, once it lifts, rather than as it touches down, so a swipe or a scroll that starts on a task's status doesn't open its menu.
- **Order** within a group is the items' sort keys. Dragging an item within its group is one change to its key; dragging it into another group changes its status and places it where it was dropped. ⌥↑ and ⌥↓ move it one place within its group, keeping focus on it. Changing an item's status from its menu keeps its key, so it lands in its new group where that key falls.

## Timeline and dependencies

- **A project's timeline** (`components/ProjectTimeline.tsx`) is the project's other view: the top bar's toggle, ⌘K or **V** switches between its list and its timeline, remembered on each device. Item names run down the left; across the top are the months (each name stays in view while any of the month does) and the Mondays; today is a line. Each item's bar runs from its start to its due date, coloured by status (in progress, finished, not started), with its title inside if it fits; a milestone is a diamond on its day. Rows are in start order. A tap on a name or a bar opens the item. Weeks, Months and Year zoom it, remembered on each device, and **Today** scrolls back to now, which is where it opens. Items without dates are listed underneath as **No date yet**; dragging one onto the timeline (pressing and holding first, on a touch screen) gives it the day it's dropped on as its start and due date, shown beside it as it's dragged.
- **Dependency arrows** run from each item to what waits on it, among the items on the timeline, drawn in SVG under the bars from the same layout (rows are measured, since their height follows zoom and the phone's text size). Where an item starts before what it waits on is due, the arrow and both items are red, and the timeline's top says how many; **Move later tasks back** then moves everything that waits later, as little as needed, all in one go (`resolveConflicts`). A link to an item in another project shows in the item's panel rather than as an arrow.
- **Moving bars** (`components/TimelineBar.tsx`): dragging a bar moves the item, and dragging either end changes its start or due date, never past the other end; a milestone only moves. With a mouse a drag starts once the pointer moves; on a touch screen, after pressing and holding, as in the list, so scrolling starts on the timeline's empty parts. The bar shows its new dates as it goes, Escape lets go without saving, and the change is saved once, on letting go, with both dates set. A tap opens the item. With a bar focused, ← and → move it a day, and ⇧← and ⇧→ change its due date.
- **A project waits on projects** from its page: **Waiting on…** beside its dates (`components/ProjectLinks.tsx`) opens the same Waiting on and Holding up lists as a task's page (`components/WaitingOn.tsx`), among the space's projects, with a red **Waiting** badge while it's waiting on one that isn't done. Links are rows of `project_dependency`.
- **The space's timeline** (`components/SpaceTimeline.tsx`), **Timeline** in the sidebar and in Search, shows every project as a bar from its start to its finish-by date, coloured by status, with the same zoom, dragging, arrows, conflicts (**Move later projects back**) and **No date yet** as a project's timeline; it's the same component (`components/Timeline.tsx`). Dragging a project changes its Start and Finish by dates, and tapping one opens it.
- **Two levels:** a space timeline with projects as bars and project dependencies, and a project timeline with items as bars and item dependencies.
- **Our own timeline** ([ADR-0008](adrs/0008-build-our-own-timeline.md)): the layout (the days shown, where each bar falls, what a drag does) is pure and tested in `packages/core/src/timeline.ts`, the view draws rows and bars from it, and dependency arrows are SVG over the same layout.
- An **No date yet** sidebar lists items without dates, to drag onto the timeline.
- **Dependencies are finish → start only.** Milestones are zero-length items shown as diamonds.
- **When a blocker moves later, dependants don't move on their own.** The conflict is highlighted, and a **Move later tasks back** button moves them, sent as one batch of changes.
- A drag is saved once, when it's dropped.
- The rules are a pure module (`packages/core/src/schedule.ts`), shared by both timeline levels and checked again after every sync:
  - **A task starts** on its start date (or its due date if it has none, and always for a milestone) and **ends** on its due date (or its start date if it has none).
  - **Blocked** (waiting, on screen): something it depends on isn't finished. A dependency on something deleted doesn't count.
  - **Loops:** a link that would make one is refused (`wouldLoop`); loops that arrive through sync, half made on each of two devices, are found with Tarjan's algorithm and flagged (`inLoops`).
  - **Conflicts:** a blocked task that starts before its blocker is due. Starting on the day it's due is fine; finished tasks, and tasks without the dates to tell, don't conflict.
  - **Resolving every conflict at once** (`resolveConflicts`) shifts dependants for each conflict's blocker, again until nothing more moves, since shifting can make a conflict further on; each task moves once, to where it ends up. Conflicts within a loop are left: only removing a link fixes those.
  - **Shifting dependants** (Move later tasks back, on screen) moves everything downstream of a task later, keeping each one's length, as little as needed and in dependency order, so nothing downstream conflicts. Nothing moves earlier, and finished tasks and tasks in a loop stay where they are.

## Other features

- **Views:** list and timeline.
- **Subtasks:** one level (an item can have child items; a child can't).
- **Search:** offline full-text search over items, documents, comments and file names (SQLite FTS5), in the ⌘K menu.
- **Comments:** on projects and items, synced like any other row.
- **Activity:** "Sam moved this to Done · 2h ago", read from the change log.
- **Trash:** deleted things stay restorable for 30 days, then are removed for good on every device.

## Cost

| Service | Free limit that matters | Use here |
|---|---|---|
| Workers | 100k requests a day; 10 ms of CPU per request | Auth, sync, link previews (each a request, with up to four fetches of other sites) and upload URLs |
| Durable Objects (SQLite) | 5GB total, 1GB per object; WebSocket messages count as 1/20 of a request | One per space |
| D1 | 5GB | Users, sessions, spaces |
| R2 | 10GB stored, downloads free | Files |

None of these pause when idle. R2 bills anything over its free limit rather than blocking it, so its usage is watched.

Distribution is free too: the Android APK is installed directly, and the Windows and macOS installers are unsigned (each is allowed once, by a click-through on Windows and in System Settings on macOS).

## Repo layout

Planned:

```
regroup/
  apps/
    app/        Tauri + React: the app on all three platforms
    worker/     Cloudflare Worker, Durable Object, accounts
  packages/
    core/       the clock, the change format, merging, scheduling (pure TypeScript, tested)
  docs/
```

## Not decided yet

- How much change history compaction keeps (and so how far back activity goes).
- The maximum file size, and how many recent files the phone keeps offline.
- Whether to encrypt the local database (SQLCipher).
- Later: reminders and notifications, project templates, a board view, presence and live cursors, a website.
