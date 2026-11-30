# Phase 06. Photos and files on notes

- **Status:** Done
- **Started:** 2026-11-30
- **Finished:** 2026-11-30

## Goal

Let notes keep **photos and files**: a scan of a contract, a screenshot of a venue, a PDF of grant guidance, a photo of the barn. Added from the Mac or a phone, or shared from another phone app, seen as previews everywhere, opened in full when wanted, and kept within a free tier.

It comes now because notes are built (phase 05) and files are the biggest thing people keep that Regroup can't hold yet.

## Scope

**In**, in the order it's built:

1. **Files in the store:** a synced `attachment` table (its note, the file's hash, name, type, size, a preview's hash, its order), as schema version 6, deployed to the Worker first. A note's files go to the Bin with it and come back with it; a file can be removed from a note on its own.
2. **Files on the Worker:** R2, switched on by the human ([ADR-0015](../adrs/0015-keep-files-in-r2-capped-per-space.md)), with files streamed through the Worker and their hashes checked by R2 ([ADR-0017](../adrs/0017-stream-files-through-the-worker-and-let-r2-check-them.md), which replaced ADR-0016 during the step): members only, up to 25 MB a file and 2 GB a space, each file stored once. Checked by the smoke script.
3. **Files on the device:** kept in the app's own folder by hash, through the Rust shell; files added offline wait in a queue and upload when back online; a file downloads the first time it's opened, then stays.
4. **Previews:** a small picture made on the device for each photo, uploaded beside it and downloaded by every device straight away, so cards and notes show pictures offline. Other files show an icon by their type.
5. **A note's files:** shown in its panel as previews and rows; **Add files** to pick them (and take a photo, on a phone), or drag them in on the Mac; a photo opens large in the app, other files open in the device's own app for them. A note's first photo is its card's picture when it has no link picture.
6. **Save to notes for photos and files:** Android's share menu takes photos, screenshots and PDFs (one or several) into a note.
7. **The words:** Files, Add files, Remove, and the messages for a file too big or a space full, in the glossary first.

**Out:**

- **Previews of PDFs' pages:** they'd need a PDF reader in the app; a PDF shows an icon, its name and size, and opens in the device's own viewer.
- **Clearing out files no longer attached:** deleting a file doesn't free its space until this comes, so 2 GB a space counts everything uploaded. Before spaces fill.
- **Files on tasks directly:** files belong to notes, which link to tasks ([ADR-0010](../adrs/0010-keep-everything-that-isnt-a-task-as-a-note.md)).
- **Pinning files for offline use** ahead of opening them, and videos.
- **Pasting a picture into a note.**
- **Encrypting files so even Cloudflare can't read them:** R2 encrypts what it stores, as the rest of Regroup's data is; keeping the keys on devices only is a bigger decision for later.

## Acceptance criteria

- [x] `bun run check` passes, with tests for attachments in the store, the size and cap rules, and the upload queue; the smoke script checks the Worker's file rules (members only, 25 MB, the 2 GB cap, the hash).
- [x] On the Mac, files picked or dragged into a note upload, and show on the phone as previews, opening in full when tapped.
- [x] On an Android phone, a photo taken or picked from a note, and a photo or PDF shared with Save to notes, shows on the Mac.
- [x] A file added while offline shows at once, uploads when back online, and then reaches the other device.
- [x] A file over 25 MB, or one that would take a space past 2 GB, is refused with a message in everyday words, and nothing past the cap is stored.
- [x] A note's photos show as previews offline, on every device, once synced.
- [x] Removing a file, or deleting its note and restoring it from the Bin, behaves as for the rest of a note.
- [x] R2 stays inside the free tier, and nobody outside a space can read its files.

## Risks and open questions

- **Picking files and taking photos in Tauri's Android web view:** a file input has to reach Android's picker and camera. To prove first.
- **Shared files on Android** arrive as `content://` addresses the web view can't read; the Kotlin side copies them into the app's folder first.
- **Hashing 25 MB in the Worker** counts towards its CPU time per request; to measure.
- **Big files through the JavaScript bridge to Rust** may be slow as they're copied; to measure, and stream if needed.
- **Opening a file in the device's own app** needs Tauri's opener to reach a file in the app's folder, on Android through its file provider.

## Outcome

**Notes now keep photos and files.** Scans, PDFs, screenshots and photos are added on the Mac (picked or dragged in) or a phone (picked, taken with the camera, or shared from another app), shown as previews on every device even offline, opened large or in the device's own app, and kept in R2 within a cap per space. All eight criteria pass, tried on the Android emulator, the human's phone and the Mac against the deployed Worker.

**Built:**

- **Files in the store** (schema version 6, deployed to the Worker first): `attachment`, each file by the SHA-256 of its content, with a local upload queue.
- **Files on the Worker:** R2, members only, 25 MB a file and 2 GB a space counted in D1, streamed through without the Worker reading them while R2 checks each hash ([ADR-0017](../adrs/0017-stream-files-through-the-worker-and-let-r2-check-them.md)); checked by the smoke script against the deployed Worker.
- **Files on the device:** kept by hash in the app's folder through the Rust shell; queued while offline and sent once sync catches up; fetched the first time they're wanted, their hashes checked; deleted on signing out.
- **Previews:** made on the device, 480 pixels at most, sent before the photo, and fetched by every device whenever sync catches up.
- **A note's files on screen:** previews that open large, rows that open in the device's own app (the opener on the Mac, the app's file provider on Android), Add files, Take a photo, dragging in on the Mac, each file's upload state; a card shows its note's first photo.
- **Save to notes for photos and PDFs**, one or several, copied by Android into the app's cache first.

**Learnt:**

- **On the free plan a Worker can't hash 25 MB** within its CPU time; R2 checks a hash itself, so files stream through untouched.
- **Tauri's bridge carries raw bytes on the Mac but only JSON on Android**, where bytes arrive as a list of numbers; the Rust side takes either.
- **Android's opener can't open a file**, only links, since a plain path can't be lent to another app; a file provider can.
- **Android's command line can't lend another app's photo**, so sharing has to be tested from a real app's Share button.
- **Nothing told the screen when the upload queue emptied**, so files kept saying they weren't saved online; and the sync swallowed failures, so the one case of a file stuck on the Mac couldn't be explained. Both are fixed: the screen is told, and failures are logged.

**Changed from the plan:**

- The Worker doesn't hash files; R2 does (ADR-0017 replaced ADR-0016).
- Files have their own rate limit, 600 a minute, as a new device fetches every preview at once.

**Left for later:** clearing out files no longer attached (before a space nears 2 GB); previews of PDFs' pages; pinning files for offline use before they're opened; videos; pasting a picture into a note; encrypting files so only devices can read them; taking tracking parts out of saved links.

**ADRs:** [0015](../adrs/0015-keep-files-in-r2-capped-per-space.md) (files in R2, capped per space), [0016](../adrs/0016-send-files-through-the-worker.md) (files through the Worker, superseded), [0017](../adrs/0017-stream-files-through-the-worker-and-let-r2-check-them.md) (streamed through, checked by R2).
