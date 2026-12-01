# Phase 17. Welcome and Learn more

- **Status:** Proposed
- **Started:** —
- **Finished:** —

## Goal

Someone opening Regroup for the first time gets three answers without having to look for them: what an area is, how it differs from a project, and whether a project goes in an area. They get those answers on the first screen they see, and can start with a tap. Anyone who wants more, now or later, can find it in the app.

It comes now because areas and projects are new ideas to most people, and there's nothing in the app yet that explains them.

## What the research says

- **Tours of cards don't help.** In Nielsen Norman Group's test of 70 people, a swipe-through deck of tutorial cards left task success no better (91% against 94% for those who skipped it), and made tasks feel harder. NN/g's advice is to skip onboarding where possible, and to teach in the screens themselves. ([mobile tutorials](https://www.nngroup.com/articles/mobile-tutorials/), [mobile app onboarding](https://www.nngroup.com/articles/mobile-app-onboarding/))
- **Most people never tap an ⓘ.** NN/g's rule of thumb is that only those who are stuck or want reassurance do, so nothing needed belongs only behind one. ([info tips](https://www.nngroup.com/articles/info-tips-bad/))
- **People try first, then search.** Newcomers to an app tried for about 3 minutes, then 73% went to Google, while non-technical newcomers trusted the app's own help most but often didn't know what to search for. Nobody can search the web for help with Regroup, so the help has to be inside it. ([Kiani et al., CHI 2019](https://hci.cs.sfu.ca/KianiCHI2019.pdf), [paradox of the active user](https://www.nngroup.com/articles/paradox-of-the-active-user/))
- **Empty screens teach well.** Help shown in an empty screen, when it's needed, is remembered better than an introduction, and the screen can offer the next step directly. ([empty states](https://nngroup.com/articles/empty-state-interface-design))

## Scope

**In**, in the order it's built:

1. **The words, first.** What an area, a project, a task and a note are, the welcome, the Learn more page and the hint text go into [words.md](../words.md) and are agreed before any screen shows them. The answers they're built around:
   - **An area** is something you look after that's never finished, like Home, Money, Health or the kids.
   - **A project** has a finish line: "Move house" will be done one day, "Home" never will.
   - **They sit side by side**, not one inside the other. A task goes in an area if it's part of keeping up, and in a project if it's part of finishing something. If you choose wrong, Turn into… swaps it.
2. **The welcome, on an empty What's on.** In a new space, What's on shows a welcome in place of its usual "Nothing on today":
   - the three answers above, in a few lines, and that tasks go in either, with the ones for today shown here
   - **What do you look after?**, with Home, Money, Health and Kids, each made into an area with one tap and gone from the list once made
   - **New area** and **New project**, which name a new one as ⌘K's do (on a phone, in the slid-out sidebar)
   - a line saying Everyday is ready for anything that doesn't belong anywhere else yet, so you can add a task straight away with the round +
   - **Learn more**

   **A space is new** while it has never had a task, including any in the Bin, and its only area or project is the one it started with (Everyday, whatever it's been renamed). Once it has a task or a second area or project, the welcome is gone for good, and a quiet day shows "Nothing on today" as now. This is a pure function in core, worked out from the space's own data, so every device agrees without a setting of its own.
3. **Learn more: How Regroup works.** One page with a section each for areas, projects, tasks and their steps, notes and their sections, and What's on and picking for today. Each section has what it is, how to tell it apart, examples, and what you can do with it. It fills the screen on a phone and is a panel on the Mac; Back and Escape close it. It opens at the right section from:
   - the welcome
   - **How Regroup works** in the account menu and in Search
   - **Learn more** in the empty states of a project's Tasks and Notes tabs
4. **Search answers questions.** Typing "area", "project", "task", "note" or "what's on" in Search shows **What's an area?** (and so on), which opens Learn more at that section. That's for anyone who joins a shared space with things already in it, and so never sees the welcome.
5. **Hint text when naming.** A new area's name field suggests "Home, Money, the kids…", and a new project's suggests "Move house, plan the wedding…".

**Out:**

- **A deck of welcome cards or a tour,** for the reasons above.
- **ⓘ icons.** Few people tap them, and the welcome, Search and the empty states reach the same page. They can come later if testing shows people looking for one.
- **Projects inside areas.** They stay side by side ([ADR-0026](../adrs/0026-keep-areas-and-projects-in-one-table.md)). If using the app shows people wanting a project under an area, such as Kitchen renovation under Home, an optional link from a project to an area is a phase of its own.
- **A welcome of its own for someone joining a shared space.** They find answers through Search and the account menu; one for them can follow if it's needed.
- **Videos.**

## Acceptance criteria

- [ ] The welcome, Learn more, the Search answers and the hint text use the wording agreed in words.md, word for word.
- [ ] `bun run check` passes, with table-driven tests for when a space is new: brand new; with a task; with only a task in the Bin; with a second area; with a project; with Everyday renamed; with Everyday deleted and another made.
- [ ] Signing up on the Mac and on the phone, What's on shows the welcome, and it fits a phone's screen with no more than a short scroll.
- [ ] Tapping Home makes an area called Home, which shows in the sidebar, and Home leaves the list. New area and New project name a new one, on the phone too.
- [ ] Once there's a task, or a second area or project, the welcome is gone on every device and doesn't come back. A day with nothing on shows "Nothing on today".
- [ ] Joining a space that already has tasks never shows the welcome.
- [ ] Learn more opens at the right section from the welcome, the account menu, Search and the empty Tasks and Notes tabs. It fills the screen on the phone and is a panel on the Mac, and Back and Escape close it.
- [ ] Typing "area", "project", "task", "note" or "what's on" in Search shows the matching question, which opens Learn more there.
- [ ] Naming a new area or project shows its examples.
- [ ] Everything reads well in Black, White and a light and a dark gradient, by keyboard and by touch.

## Risks and open questions

- **Length on a phone.** Three answers, four suggested areas, two buttons and a line about Everyday is a lot for one screen. The words come first so they can be cut down before they're drawn.
- **Areas made with a tap might not be wanted.** Someone may tap Kids without having any. Deleting an area is already a right-click or a press and hold away, and goes to the Bin.
- **The welcome looks only at the space, not the person.** Someone who signs up but is then invited to a space with tasks won't see it, which is intended. Someone making a second empty space of their own will see it again, which is probably right.
- **Learn more could go stale** as the app changes. Its words live in one file beside the glossary, and a change to an area, project, task or note means checking it too.

## Outcome

Filled in when the phase ends.
