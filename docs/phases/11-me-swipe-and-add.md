# Phase 11. Swipe and add on Me

- **Status:** In progress
- **Started:** 2026-12-01
- **Finished:** —

## Goal

Make Me somewhere you get things done, not just look: swipe a task right to mark it done, with a moment to undo it, and add a task from a round **+**, with its description, day and project, without going to the project.

It comes now because Me is where the app opens, and today a task seen there has to be opened to finish it, and a new one has to be added in a project and given a date there.

## Scope

**In**, in the order it's built:

1. **Adding a task from Me:** a round **+** at the bottom right of Me (on the Mac too) opens **New task**: the title, a description, the **day** it's due (today to start with; tap it for the calendar) and its **project**, listing the space's projects and starting on the one you last added to from Me on this device, or the first. Enter in the title, ⌘Enter anywhere or **Add task** adds it (To do, at the end of its project's list) and closes the form; Escape or Back closes it without adding. The task shows under the heading its day puts it in, and empty headings stay hidden. **C** (and **New task** in Search) opens the form, so C does something on Me now. (Planned at first as a **+** on each heading; changed with the human to one round button, the usual pattern on phones, with a description added.)
2. **Swiping right to mark done**, on a touch screen: the row follows your finger, with a green check showing behind it; letting go past a third of the row's width marks the task done, and short of that it springs back. Up and down still scrolls the page, and a tap still opens the task. A mouse doesn't swipe; the status menu does the same.
3. **Undo:** marking a task done on Me, by swiping or from the status menu, shows "Done · Undo" with the task's title at the bottom of the screen for five seconds; Undo puts back the status it had. A second task done replaces the first's bar.
4. **The words:** New task, "Task title", "Add a description…", Add task, and "Done · Undo", in the glossary first.

The task's order in its project's list is worked out the same way as adding from the project, so that code moves into one shared place first.

**Out:**

- **Retiring the Inbox:** agreed that it's confusing, but it reaches further than Me: the share menu saves there, tasks and notes in it today need a project, and Search, the sidebar and the project pickers offer it. Its own phase, next, with an ADR. Until then, Me's project pill doesn't offer the Inbox; with no projects at all, a task added on Me goes there.
- **iOS:** Regroup builds for macOS and Android only; swiping comes to Android and any touch screen.
- **Swiping elsewhere** (a project's list, the timeline), and swiping left for anything.
- **Adding a task from a project's list** with a description: the list's quick row stays a title only.

## Acceptance criteria

- [ ] `bun run check` passes, with table-driven tests for when a swipe counts (how far, how sideways), for the shared ordering of a new task, and for a description's lines becoming paragraphs; the smoke script still passes.
- [ ] On the Mac and a phone, the round **+** on Me opens New task; a task added with a title, description, day and project shows under the right heading, in that project, with its description on its page; the project starts on the last one used on that device.
- [ ] **C** on Me opens New task; Escape and Back close it.
- [ ] On the phone, swiping a task right past a third marks it done and it leaves Me; a shorter swipe springs back; scrolling and tapping still work.
- [ ] "Done · Undo" shows for five seconds after a task is done on Me, and Undo brings the task back with its old status, on the Mac and the phone.
- [ ] A task added or done on one device shows on the other.
- [ ] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **Swipes and scrolling:** a finger moving mostly sideways swipes, mostly up or down scrolls; Android's own Back gesture starts at the screen's edge, so a swipe starting there is left to Android.
- **A task done by mistake** with no undo once the bar has gone: it's still in its project, under Done.
- **The form on a phone** has to stay above the keyboard, and the round + mustn't hide the last task on the page.

## Outcome

Filled in when the phase ends.
