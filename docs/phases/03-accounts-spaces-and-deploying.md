# Phase 03. Accounts, spaces and deploying

- **Status:** Done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

## Goal

Make the app something two people can really share, from anywhere: an account each, spaces you invite each other into, and the Worker deployed to Cloudflare, so phones and laptops sync over the internet rather than through a cable to this Mac. The one development token and space go away.

It comes now because the app is worth using (phase 02), but only on one person's devices, on one Wi-Fi network.

## Scope

**In**, in the order it's built (steps 4 and 5 swapped on 2026-11-30, so that switching spaces can be tried with two real ones; the database per space that signing in needs comes with step 5, [ADR-0006](../adrs/0006-keep-one-database-per-space-on-each-device.md)):

1. **Accounts on the Worker:** our own, in D1, with email and password ([ADR-0005](../adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md), decided 2026-11-30: the free plan's 10ms of CPU per request is too little to hash a password on the Worker, so the device stretches it first). Signing up, signing in and signing out. Sessions last 90 days and are renewed whenever they're used. The app sends its session token as a bearer token (and as the WebSocket subprotocol it already uses), not a cookie, since the app isn't served from the Worker's address.
2. **Keeping the token safe on the device:** in the operating system's keychain (macOS Keychain, Android Keystore, Windows Credential Manager when Windows comes), never in SQLite or the web view's storage.
3. **Spaces, members and invites** in D1: signing up makes your first space; a member makes an invite code (or link) that someone else signs in and redeems to join; a user can be in several spaces. The Worker checks on every connection that the user is a member of the space, and each Durable Object knows which space it is rather than reading a development setting.
4. **Signing in in the app:** a sign-in and sign-up screen before anything else on a device that has never signed in; afterwards the app opens straight into your data, online or not, and never asks again unless the session has expired or you sign out. Signing out removes the token and that account's local databases from the device. Each space has its own SQLite database on the device, so each has its own data, clock and place in the server's log ([ADR-0006](../adrs/0006-keep-one-database-per-space-on-each-device.md)).
5. **Several spaces on one device:** the sidebar shows which space you're in and switches between them, and the device syncs every space it's in.
6. **Deploying:** the Worker, its D1 database, Durable Objects and secrets on your Cloudflare account's free plan, at a `workers.dev` address. The app gets that address for a release build (and the content security policy allows it), while development builds keep using `wrangler dev`.
7. **`sync-e2e` and the smoke test** sign in as test users in a space of their own, against `wrangler dev` or the deployed Worker, so they no longer leave test data where people work.
8. **Carried from phase 02:** trying every keyboard shortcut on macOS itself.
9. **Fixes from the security review** (2026-11-30, after deploying):
   - signing up needs a shared sign-up key ([ADR-0007](../adrs/0007-require-a-shared-sign-up-key.md)), and the account endpoints are rate-limited
   - an open sync connection is rechecked, so it ends when its session or membership does, and a change must carry its sender's user id
   - the Worker answers only over HTTPS (except locally), with security headers
   - the development token goes, with the smoke and sync tests signing up their own users (this is step 7)
   - a daily tidy-up of D1, and size limits on what a device can send
   - a release-signed Android build, with no backups of the app's data, on the phone
   - the Rust crates audited for known vulnerabilities

**Out:**

- Password reset (decided 2026-11-30): Resend's free plan only sends to its account owner's address without a verified domain. Until reset exists, a forgotten password is reset by hand from the Cloudflare dashboard.
- Signing in with Google or a passkey, and changing email or password.
- Signing in with a code sent by email instead of a password: it needs a way to send email to anyone, which on a free plan means a domain you own (Resend) or sending through a personal mail account. Considered and left for later on 2026-11-30.
- Roles and permissions inside a space: every member can do everything, as designed.
- Leaving a space, removing a member, and deleting an account.
- Files, comments, dates and the timeline: later phases.
- Windows.

## Acceptance criteria

- [x] `bun run check` passes, with tests for invite codes (single use, expiring), membership checks, session handling, and opening more than one space's database on a device.
- [x] You can sign up and sign in with email and password on macOS and on Android; afterwards the token is in the keychain, and not in SQLite, local storage or the app's files.
- [x] Signed in once, the app opens and works with no connection, without asking you to sign in.
- [x] A second account joins your space with an invite code; from then on both accounts see and edit the same projects live. A used or expired invite code doesn't work.
- [x] A user in two spaces switches between them in the sidebar, and each space's projects, items and labels stay apart.
- [x] A signed-in user who isn't a member of a space can't connect to it, and nor can anyone without a valid session: the smoke test checks both against the Worker.
- [x] The Worker is deployed on Cloudflare's free plan, and the Mac and a real Android phone sync through it over the internet, with no `adb reverse` and no `wrangler dev`, including after a while offline.
- [x] Signing out removes the token and that account's data from the device; signing back in brings the data back from the server.
- [x] `sync-e2e` and the smoke test run in a space of their own, against `wrangler dev` and against the deployed Worker, and leave nothing in anyone else's space.
- [ ] Every keyboard shortcut works on macOS itself.
- [ ] Nothing costs money: the Cloudflare dashboard shows usage well inside the free limits.

## Risks and open questions

- **You need a Cloudflare account**, and to sign Wrangler in to it (`bunx wrangler login`, which opens a browser): an account is yours to create, and I can't sign in for you.
- **The development space's data** (decided 2026-11-30): it isn't copied. Your first real space starts empty, and the development space stays on the local Worker for testing.
- **The keychain on Android** needed no native code of our own (found 2026-11-30): `keyring-core`'s Android store keeps the token in the app's private preferences, encrypted with a key held in the Android Keystore, and Tauri already sets up the Android context it needs.
- **Hashing passwords on the Worker** doesn't fit the free plan's 10ms of CPU (decided 2026-11-30, [ADR-0005](../adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md)): the device stretches the password with PBKDF2, and the Worker runs its own accounts rather than Better Auth.
- **macOS asks for keychain access after a rebuild** (found 2026-11-30): the keychain lets only the app that saved an item read it, and an unsigned build counts as a different app each time, so a rebuilt app shows a dialog (Always Allow answers it until the next rebuild). Released builds would ask once per update. Builds are now signed with the same certificate every time (`apps/app/scripts/`); with a self-signed certificate the keychain still goes by each build's code hash, since it has no Apple team, so the built `.app` asks after each rebuild. A free Apple Development certificate has a team, which should stop it.
- **The development space's Durable Object** knows its space from a setting today; each space's object has to learn its own id, and the deployed Worker starts with no data at all.

## Outcome

**Regroup is live and shared:** each person signs up (with the sign-up key) and in, the token is kept in the keychain, spaces are joined with invite codes and switched between in the sidebar, and the Worker runs on Cloudflare's free plan, where the Mac and a real Android phone sync over the internet, including after time offline. Nine of the eleven criteria pass; trying every keyboard shortcut on macOS and checking the free limits after some real use carry over to phase 04.

**Built:**

- **Accounts:** our own, in D1, with the password stretched on the device ([ADR-0005](../adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md)); 90-day sessions renewed on use; limits on guessing.
- **Spaces, members and invite codes**, checked on every sync connection and again while it stays open.
- **The app:** sign-in, sign-up and signing out; the token in the macOS keychain and the Android Keystore; a database per space and one for the device ([ADR-0006](../adrs/0006-keep-one-database-per-space-on-each-device.md)); switching spaces, with every space syncing; inviting and joining.
- **Deploying:** the Worker, D1, Durable Objects and secrets on the free plan; release builds pointed at it; "Regroup Dev" as a separate app for development.
- **Fixes from a security review** after deploying: a shared sign-up key ([ADR-0007](../adrs/0007-require-a-shared-sign-up-key.md)); rate limits; open connections ending with their session; a change must carry its sender's user id; HTTPS only with security headers; no development token; a daily tidy-up of D1; size limits; a release-signed, non-debuggable Android build with no backups; dependencies audited.
- **Added at the human's request:** the logo as the macOS and Android icons, and signed macOS builds.

**Learnt:**

- **Cloudflare's free plan allows 10ms of CPU per request**, too little for a proper password hash, so the device does the slow part.
- **The macOS keychain asks again after each rebuild** unless every build is signed by a certificate with an Apple team; a self-signed one still leaves it going by each build's code hash. A free Apple Development certificate should fix it.
- **A development build and a release build with one identity share the keychain and data**, and signing in to one could have deleted the other's real data, so they're separate apps.
- **`keyring-core`'s Android store** needed no native code of our own: Tauri already sets up the Android context it needs.
- **Giving D1 its Cloudflare id moved `wrangler dev` to an empty local copy**; `preview_database_id` keeps the old one.
- **The rate-limiting binding works on the free plan**, and counts every request, including a script polling to see whether the limit has cleared.

**Changed from the plan:**

- Better Auth was replaced by our own accounts (ADR-0005).
- Steps 4 and 5 swapped, so signing in came before switching spaces.
- Sign-up became gated by a shared key, after the security review.
- Step 7 (the tests signing up their own accounts) was done as part of the security fixes.

**Left for later:** trying the keyboard on macOS; checking usage against the free limits; an Apple Development certificate for signing; password reset; leaving a space and removing a member.

**ADRs:** [0005](../adrs/0005-stretch-passwords-on-the-device-and-run-our-own-accounts.md) (stretch passwords on the device, run our own accounts), [0006](../adrs/0006-keep-one-database-per-space-on-each-device.md) (a database per space on each device), [0007](../adrs/0007-require-a-shared-sign-up-key.md) (a shared sign-up key).
