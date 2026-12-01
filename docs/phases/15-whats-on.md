# Phase 15. What's on

- **Status:** Done
- **Started:** 2026-12-01
- **Finished:** 2026-12-01

## Goal

Me becomes **What's on**, where the app opens. Its **Today** holds two kinds of thing:

- **Firm:** what has to happen today, because it's overdue or due today. It stays until it's done or its date changes.
- **Soft:** what you've picked to do today. It never goes red, and if it isn't done it waits under From yesterday the next day, where you choose to keep it or let it go.

Below Today, **Coming up** holds what's due later. In a shared space, you see everyone's day or just yours.

This is GTD's split between what has to happen on a day and what you choose to do when the day comes, without a calendar. Plans put on a calendar tend to slip, and once they do, the calendar stops being trusted. It comes after phase 14 because "just yours" needs tasks with someone doing them.

## Scope

**In**, in the order it's built:

1. **Picks and the grouping, in core** ([ADR-0028](../adrs/0028-keep-todays-picks-per-person.md), written with this step).
   - **A pick is a row of its own:** a new synced table, `today_pick`, with a task and a day. Who picked it is the row's `created_by`, so each person's Today is their own, while everyone in the space can see it. A pick can't be a field on the task, because two people share a task but each has their own day.
   - **A pure function groups the page:** Today (overdue, due today, picked today), From yesterday, and Coming up (This week, then Later).
   - Table-driven tests cover each group, a task that's both due and picked, and both settings of Everyone / Just me.
2. **What's on, instead of Me:** in the sidebar, the top bar and Search. The greeting stays.
   - Today lists what's overdue (in red), what's due today, then what's picked, with no label of its own: you know why it's there. Each shows where it's from. A task that's due and picked shows once, as due.
   - Coming up lists This week, then Later.
   - Swiping right to mark done, and "Done · Undo", work as now.
3. **Choose for today, the main way to pick.** GTD's choosing step needs everything you could do in one place, rather than a trip through each area and project every morning. A **Choose for today** button on What's on (also in ⌘K) opens a sheet. On a phone it fills the screen, with room for the keyboard when searching; on the Mac it's a panel over the page. Android's Back closes it.
   - **Suggested** comes first: what's left from yesterday, tasks you've marked Doing, and tasks due this week, as the likeliest picks.
   - **Then each area and project**, areas first, with its To do and Doing tasks. Someday tasks are left out, since GTD doesn't treat someday as something you can act on yet. So are tasks that are done, and, in a shared space, tasks that are someone else's.
   - **Find a task**, a search box at the top.
   - **Tapping a task ticks it** for today, and tapping again unticks it. A count shows how many are ticked ("3 for today"), and **Done** closes the sheet. On the Mac, ↑ and ↓ move through the sheet, Space ticks, and Enter closes it.

   What the sheet suggests, and what it lists under each area and project, is a pure function in core with table-driven tests.
4. **Quick picks, through the day:**
   - **Do today** and **Not today** in a task's right-click menu, on its page and in ⌘K
   - **D**, for the open task or the selected one
   - on a touch screen, swiping a row left in Coming up
   - a picked task shows a small mark on its row in a project's list

   **In a shared space, picking a task that nobody has makes it yours,** in the same edit, from the sheet or a quick pick. A task that's already someone's stays theirs.
5. **From yesterday, at the top:** when unfinished picks are left from the last day you picked anything, one line heads the page: "2 from yesterday" (or "2 from Friday"), with **Keep all** and **Choose**.
   - **Keep all** picks them all for today.
   - **Choose** opens the sheet with them under Suggested. Any left unticked when you close it are let go.

   Once you've answered, the line goes. A task that's let go stays where it is in its project. If you ignore the line, the leftovers drop off when the next day's picks take their place, so they can't build up.
6. **Everyone / Just me**, in a shared space only, remembered per device:
   - **Everyone** shows every due task and everyone's picks, each with the person's photo, and a dashed circle for a task with nobody.
   - **Just me** shows due tasks that are yours or nobody's, and your own picks.

   On your own, neither shows.
7. **New task on What's on** (the round + and C) starts **picked for today, with no due date**, rather than due today. A task only gets a deadline when you give it one. This changes phase 11's form: the day becomes optional, and "Do today" starts on.
8. **The words:** What's on, Today, Coming up, Choose for today, Suggested, "3 for today", Do today, Not today, "2 from yesterday", "2 from Friday", Keep all, Choose, Everyone and Just me go into the glossary first. Me comes out, other than as an example of a space's name.

**Out:**

- **Picking a day ahead** ("Thursday", chosen on Monday): you choose on the day, as GTD has it. Look again if Today and From yesterday turn out not to be enough.
- **A calendar**, anywhere.
- **A weekly review:** the next thing worth building after this, to keep the whole thing honest.
- **An Inbox for notifications** ("Sam gave you a task").

## Acceptance criteria

- [x] `bun run check` passes, with table-driven tests for the groups, a task both due and picked, what Choose for today suggests and lists (leaving out Someday, done and someone else's tasks), leftovers after one day and after a weekend, picking a task with nobody making it yours, and Everyone / Just me. The smoke script and `sync-e2e` still pass.
- [x] Choose for today opens from What's on and ⌘K, as a sheet on the phone and a panel on the Mac, with Suggested first and then each area and project. Tapping (or Space) ticks and unticks, the count follows, Done (or Enter, or Back) closes it, and the ticked tasks are in Today.
- [x] What's on replaces Me everywhere people see it. Today shows overdue, due today and picked tasks, and Coming up shows This week and Later.
- [x] A task can be picked and unpicked from its menu, its page, ⌘K, D and (on the phone) a swipe left in Coming up. The pick shows on your other device and, in a shared space, on the other person's Everyone view, but never on their Just me.
- [x] In a shared space, picking a task with nobody makes it yours, and picking someone else's leaves it theirs.
- [x] The morning after unfinished picks, a line at the top says how many are left from yesterday. Keep all puts them in Today. Choose opens the sheet with them suggested, and lets go of any left unticked. Ignored leftovers are gone a day later.
- [x] New task on What's on adds a task picked for today with no due date, unless you give it one.
- [x] On your own, What's on shows no Everyone / Just me and no photos.
- [x] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **Picking someone else's task:** it stays theirs and shows on your Today too. Check during the phase that this reads clearly, or whether picking it should ask first.
- **The day is the device's own** (`YYYY-MM-DD`), so a pick made late at night on a plane belongs to the day the device thinks it is.
- **Older versions** skip the new table, so they show no picks and leave them alone.
- **A long sheet:** a space with many projects could make Choose for today long to scroll. Suggested and Find a task should carry most mornings; if not, each area and project could fold up.
- **Today getting long:** firm tasks can't be let go, only done or moved. If Today regularly overflows, the fix is fewer due dates, which the weekly review is for.

## Outcome

Built as planned ([ADR-0028](../adrs/0028-keep-todays-picks-per-person.md)): picks are rows of their own (`today_pick`, schema version 11), grouped by pure functions in core (`today.ts`). Me became What's on, with Today, Coming up and Everyone / Just me; Choose for today, Do today and Not today from a task's menu, its page, ⌘K, D and a swipe left; leftovers from yesterday with Keep all and Choose; and New task starting picked for today.

All criteria passed: checked by `bun run check`, the smoke script and `sync-e2e`, and tested by the human on the Mac and the phone.

Changed from the plan after testing on the phone: Choose for today fills the screen on a phone rather than rising from the bottom; Everyone / Just me are shadcn's segmented tabs, as are every other choice of views; a task's day is written the same way on every row (Today, Tomorrow, the weekday, then "31 Dec"), and What's on leaves it off a task due today. A picked task keeps its due date, as intended: the date is the deadline, picking only says you'll do it today.
