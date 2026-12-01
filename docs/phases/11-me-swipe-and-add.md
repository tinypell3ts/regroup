# Phase 11. Swipe and add on Me

- **Status:** In progress
- **Started:** 2026-12-01
- **Finished:** —

## Goal

Make Me somewhere you get things done, not just look: swipe a task right to mark it done, with a moment to undo it, and add a task straight into Today, This week or Later, choosing its project and day as you type.

It comes now because Me is where the app opens, and today a task seen there has to be opened to finish it, and a new one has to be added in a project and given a date there.

## Scope

**In**, in the order it's built:

1. **Adding a task under a heading:** **Today**, **This week** and **Later** always show, each with a **+**; **Overdue** shows only when something is. The **+** opens a row at the end of its group: the title, a **day** pill and a **project** pill. Under Today the day is today; under This week and Later you pick it from the calendar, which opens with the row, and Enter waits until a day is picked. The project pill lists the space's projects, starting on the one you last added to from Me on this device, or the first project. Enter adds the task (to Todo, at the end of its project's list) and keeps the row open for the next; Escape closes it. The new task shows in the group its day puts it in. **C** (and **New task** in Search) opens the row under Today, so C does something on Me now.
2. **Swiping right to mark done**, on a touch screen: the row follows your finger, with a green check showing behind it; letting go past a third of the row's width marks the task done, and short of that it springs back. Up and down still scrolls the page, and a tap still opens the task. A mouse doesn't swipe; the status menu does the same.
3. **Undo:** marking a task done on Me, by swiping or from the status menu, shows "Done · Undo" with the task's title at the bottom of the screen for five seconds; Undo puts back the status it had. A second task done replaces the first's bar.
4. **The words:** the day and project pills' labels, "Pick a day", and "Done · Undo", in the glossary first.

The task's order in its project's list is worked out the same way as adding from the project, so that code moves into one shared place first.

**Out:**

- **Retiring the Inbox:** agreed that it's confusing, but it reaches further than Me: the share menu saves there, tasks and notes in it today need a project, and Search, the sidebar and the project pickers offer it. Its own phase, next, with an ADR. Until then, Me's project pill doesn't offer the Inbox; with no projects at all, a task added on Me goes there.
- **iOS:** Regroup builds for macOS and Android only; swiping comes to Android and any touch screen.
- **Swiping elsewhere** (a project's list, the timeline), and swiping left for anything.
- **Adding under Overdue**, since a new task with a day already gone isn't something to plan.

## Acceptance criteria

- [ ] `bun run check` passes, with table-driven tests for when a swipe counts (how far, how sideways) and for the shared ordering of a new task; the smoke script still passes.
- [ ] On the Mac and a phone, Today, This week and Later always show with a **+**; adding under Today gives a task due today in the chosen project; under This week and Later it can't be added until a day is picked, and lands in the group that day belongs to; the project pill remembers the last one on that device.
- [ ] **C** on Me opens the row under Today; Escape closes it.
- [ ] On the phone, swiping a task right past a third marks it done and it leaves Me; a shorter swipe springs back; scrolling and tapping still work.
- [ ] "Done · Undo" shows for five seconds after a task is done on Me, and Undo brings the task back with its old status, on the Mac and the phone.
- [ ] A task added or done on one device shows on the other.
- [ ] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **Swipes and scrolling:** a finger moving mostly sideways swipes, mostly up or down scrolls; Android's own Back gesture starts at the screen's edge, so a swipe starting there is left to Android.
- **A task done by mistake** with no undo once the bar has gone: it's still in its project, under Done.
- **The calendar opening with the row** under This week and Later, on a phone, has to leave the title field reachable above the keyboard.

## Outcome

Filled in when the phase ends.
