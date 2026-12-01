# Phase 16. Faster cold start

- **Status:** In progress
- **Started:** 2026-12-01
- **Finished:** —

## Goal

On Android, the app opens to What's on with your tasks noticeably sooner, and we can prove it with a test anyone can run again.

The app opens many times a day for a few seconds at a time, so the wait to open it is felt more than anything else. It comes now because the screens from phases 13 to 15 are in place, so there's a settled page to make fast.

## Baseline

Measured on 1 December 2026, on the A001 (MediaTek, Android 17), with the release build:

- **Android's first frame** (`am start -W`, 6 cold starts): 152 to 212 ms. This is only Android showing an empty window, before any of the app is drawn.
- **What's on settled**, from a screen recording of 3 cold starts timed frame by frame: 733, 750 and 766 ms after the tap. One start, step by step:

| After the tap | What's on screen |
|---|---|
| 0 to 200 ms | Android's splash screen with the app's icon |
| 200 to 550 ms | **Black, nothing drawn.** The WebView is starting and loading the JavaScript, a single 1.4 MB file. |
| about 550 ms | The top bar and the round +, with no content |
| 600 to 650 ms | "Good evening" with a placeholder avatar (an orange "T", then a pink "A"), then your name |
| about 750 ms | Your photo and tasks |

**Measured by the script** before any change (`bun run --cwd apps/app cold-start`, 10 cold starts): fully drawn in a median of **813 ms**, slowest **887 ms**. The steps of one run, in milliseconds since the process started:

| Step | Takes | Ends at |
|---|---|---|
| Process starting to the page starting (Android, Tauri, the WebView) | about 250 | about 250 |
| The page's script loaded and running | about 290 | about 540 |
| Session read | about 30 | about 570 |
| The app's first draw | about 55 | about 625 |
| Database open | about 55 | about 680 |
| What's on's tasks read | about 75 | about 755 |

Android counts from the tap, about 60 ms before the process starts.

So there are two costs:

1. **About 350 ms of black screen** before anything of ours is drawn.
2. **About 200 ms of the page filling in one piece at a time**, with the avatar changing three times as it does.

## Scope

**In**, in the order it's built:

1. **Measuring, before changing anything.**
   - **Fully drawn:** when What's on first shows your tasks, the app reports it to Android's `reportFullyDrawn()`. It reaches Android's code the same way the window's colours already do (`WindowLook.kt`). Android then logs a "Fully drawn" time, the same measure the Play Console uses.
   - **Timing marks** at each step of starting:
     - the page starting to run
     - the session read from the keychain
     - the database opened
     - What's on's first reads back
     - the first draw
     - fully drawn

     They're logged with the fully-drawn report, so each run shows where its time went.
   - **A script,** `apps/app/scripts/cold-start.sh`:
     - It runs 10 cold starts of the installed release build on the connected phone, stopping the app before each.
     - It prints each run's fully-drawn time and marks, then the median and the slowest.
     - It throws away the first launch after installing, because Android does extra one-off work then.

     This file records the measured baseline once the script exists, beside the filmed one above.
2. **Speeding it up, guided by those numbers.** Which of these are worth doing depends on what the marks show. The likely ones:
   - **Less JavaScript before the first draw.** The editor, the timeline, the calendar, Search and the dialogs load once they're needed, so What's on's own code loads first. We work out what makes up the 1.4 MB from the build's own output first, and add a dependency for it only if that can't tell us.
   - **What's on's reads all at once**, rather than one after another across the bridge to the database: the account, the people in the space, the projects, the tasks and today's picks.
   - **Your name and photo from the device, ready for the first draw**, so the greeting and avatar are drawn once, finished, instead of a placeholder that's replaced twice.
   - **No black gap:** Android's splash screen stays up until the page has drawn, so the app goes from splash straight to What's on.
   - **Sync starts after the first draw**, so it never competes with drawing the page.
3. **Measuring again** with the same script, and recording the result here.

**Out:**

- **The Mac's start time.** It already feels quick. This phase only checks the Mac opens and works as before; it isn't timed.
- **Warm starts**, coming back to an app still in memory, which are already near-instant.
- **Sync speed and how quickly other people's changes arrive.** They're separate from opening the app, and sync runs beside the UI.
- **Replacing the WebView or React**, or changing the data model. If the numbers say the WebView's own start-up is most of the cost, that's a finding for a later decision, not this phase.

## Acceptance criteria

- [x] `bun run --cwd apps/app cold-start` (the script) runs 10 cold starts of the release build on a connected phone. It prints each run's fully-drawn time and marks, and the median and the slowest. The baseline it measured before any change is recorded here.
- [x] On the A001, What's on is fully drawn in under **700 ms**, the median of 10 cold starts, with the slowest under **750 ms**: 681 ms and 732 ms. (Agreed at first as under 500 ms and 650 ms; changed on 1 December 2026, once the measurements showed about 480 ms passes before the page can read anything. See Progress.)
- [ ] The same is true in aeroplane mode (under 700 ms and 750 ms), so the network is nowhere on the path to the first draw.
- [x] Filmed, the app goes from Android's splash screen straight to What's on, with no black screen between them.
- [x] Filmed, What's on's first draw already has your name and photo. The greeting never appears without your name, and no placeholder avatar shows first.
- [ ] Sync still starts on opening, shows Up to date, and picks up a change made on another device while the app was closed.
- [ ] The Mac app opens and works as before.
- [x] `bun run check` passes. If sync or the Worker changes, so do `smoke` and `sync-e2e`.

## Progress

Each change, measured with the script (median and slowest of 10 cold starts, fully drawn, as Android counts it):

| After | Median | Slowest |
|---|---|---|
| Nothing changed (the baseline) | 813 ms | 887 ms |
| The editor and the calendar loading apart; the database opening as soon as the session is known; sync waiting; your name and photo drawn once; the splash screen held | 694 ms | 713 ms |
| The stores opening in fewer trips; the other pages, Search and the dialogs loading apart | 681 ms | 732 ms |

Filmed, the app now goes from the splash screen straight to What's on with your name, photo and tasks: no black screen, and no placeholder avatar.

In aeroplane mode, with the network off (10 cold starts started 3 seconds after switching it on): a median of **677 ms**, slowest **767 ms**. The first two runs were the slowest (757 and 767 ms), with the page's script taking about 50 ms longer to load and run than in the rest; the other eight were 653 to 739 ms. Nothing on the way to the first draw waits for the network: the steps are the same as online.

Where the 681 ms goes: about 120 ms before the process starts and about 185 ms from there to the page starting (Android, Tauri and the WebView, none of it our code), then about 175 ms for the page's script to load and run, then about 200 ms reading the session, the database and What's on's tasks and drawing them. So about 480 ms passes before the page could read anything, which is why 500 ms hasn't been reached.

## Risks and open questions

- **The WebView's own start-up may be a large fixed cost** that no change to our code can reach. The marks will show how much of the black gap is the WebView and how much is our JavaScript. If 500 ms can't be reached, we record why and agree a new target rather than stretch the phase.
- **Phones vary from run to run** with temperature and what else is running. That's why the target is a median of 10, and why the phone should be plugged in and cool when it's measured.
- **Holding the splash screen too long** would only move the wait, not remove it. The splash stays up only until the first draw, never waiting on data that isn't on the device.
- **Loading code later can make the first use of something slower**, such as opening the editor or the timeline for the first time in a session. Each piece that's split off should still open without a noticeable pause.
- **Does `reportFullyDrawn()` work from a release build** reached through the web page? If it doesn't, the marks still give the same number from inside the app, measured from the process starting.

## Outcome

Filled in when the phase ends.
