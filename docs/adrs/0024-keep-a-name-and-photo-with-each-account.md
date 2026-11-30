# 0024. Keep a name and photo with each account

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

People show up in Regroup by their initials in a coloured circle and the start of their email ("lils" for lils@…). A **Me** page that opens the app wants to greet you by name, with your photo, and comments read better with "Lily" and her face than an email's first part.

A person isn't part of any one space: Andy is the same Andy in "Us" and in "Me". Everything synced so far belongs to a space, in its Durable Object; accounts, spaces and members live in D1. Files belong to a space too, kept in R2 by hash and counted against that space's 2 GB ([ADR-0015](0015-keep-files-in-r2-capped-per-space.md)).

## Decision

- **A name and a photo belong to the account**, in D1's `user` table: `name` (up to 60 characters, optional) and `photo_hash` (optional). Changing either is a request to the Worker, `PUT /me/profile`, when online; it isn't a synced change in a space.
- **The photo is small and made on the device**: a square JPEG at most 256 pixels across, made from the picked photo before sending, so it's a few tens of kilobytes. The Worker keeps it in R2 under `people/` by its SHA-256 (R2 checks the hash, as for files), refuses anything over 200 KB, and doesn't count it against any space.
- **Who can see it**: the members list each space already gives its members (`GET /spaces/:id/members`) carries each member's name and photo hash; a photo is returned only to someone who shares a space with its owner (`GET /people/:id/photo`).
- **Each device keeps what it was last told**, beside the members it already keeps, and keeps photos by hash like a space's files, so names and photos show offline.
- **Without them**, people show as now: initials on a colour of their own and the start of their email.
- **A photo is cleared from R2 as soon as it's replaced or removed**, unless another account has the same one, so photos need nothing from the daily tidy-up.

## Alternatives considered

- **A name and photo per space**, as a synced row in each space — synced and offline for free, but you'd set them again in every space, and they'd differ between spaces.
- **The photo as a space's file** — no new storage path, but it would count against one space's 2 GB, and be visible only in that space.
- **The photo in D1 itself** — one less R2 path, but D1 rows aren't meant for images, and R2 already checks hashes and serves files.
- **On this device only** — quickest, but Lily would never see it and every device would ask again.

## Consequences

- The Worker gains a profile endpoint and a photo endpoint, with the same membership check as every other request; the smoke script covers both.
- Changing your name or photo needs a connection; a device offline keeps showing the last one.
- The members list a device keeps grows by two fields; older devices ignore them.
- Photos live under `people/` in R2, apart from spaces' files under `spaces/`, which is all the tidy-up ever clears.
