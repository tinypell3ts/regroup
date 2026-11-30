# Phase 02. Projects and items

- **Status:** Done
- **Started:** 2026-11-29
- **Finished:** 2026-11-30

## Goal

Turn the spike's flat list into the app's core: projects that hold items, with statuses, priorities, labels, one level of subtasks and an order you choose, in a Linear-style layout that works with the keyboard on a Mac and with a thumb on a phone. Everything syncs through the machinery the spike proved, and stays usable offline.

It comes before accounts and deploying because it's what makes the app worth using. Accounts make it shareable, and are the next phase.

## Scope

**In**, in the order it's built:

1. **The common columns.** Every synced row gets `created_at`, `created_by`, `updated_at` and `updated_by`, worked out on each device from the changes that set its fields rather than synced as fields of their own (an ADR).
2. **Order you choose.** Fractional sort keys in `packages/core` (a key between any two keys, so moving one row is one change), with table-driven tests, including two devices reordering offline.
3. **The schema** as the store's next migration: `project` (title, status, sort key), `item` gains `project_id`, `parent_item_id`, `priority` and `sort_key`, and `label` plus the `item_label` link table. The spike's items without a project show under **No project**.
4. **Projects:** a sidebar listing them; create, rename, reorder, change status (Planned, In Progress, Paused, Completed, Cancelled).
5. **A project's items:** grouped by status like Linear, each row showing priority, title and labels; add an item inline; reorder by dragging, or with ⌥↑ and ⌥↓.
6. **An item's detail panel:** title, status, priority, labels, and its subtasks (one level: a subtask can't have subtasks).
7. **Labels:** create them with a name and colour, add and remove them on items.
8. **Deleting and Trash:** deleting a project or item hides it; **Trash** lists what was deleted and restores it. A deleted project's items go and come back with it.
9. **Keyboard:** `C` adds an item, `⌘K` opens a command menu (go to a project, new project, new item, Trash), `↑`/`↓` and Enter move through and open items, Escape closes the panel.
10. **On a phone:** the sidebar becomes a menu, the detail panel a full screen, and every action works by touch.

**Out:**

- Accounts, spaces, invites and deploying: the next phase. One development space and token still stand in.
- Dates, the timeline and dependencies: their own phase.
- Documents, comments, files and search: later phases. The spike's shared Notes document stays as it is until documents belong to projects and items.
- Emptying Trash for good after 30 days: once there's something to empty, with files.
- Windows, and a light theme.

## Acceptance criteria

- [x] `bun run check` passes, with table-driven tests for sort keys, the common columns and the new migration (including upgrading a store made by the spike). *(222 tests, including 5,000 random lists for sort keys, and stores made by the spike upgraded twice over.)*
- [x] Projects created, renamed, reordered and given a status on one device appear the same on the other within a second. *(Each done on the Android emulator, and checked on the Mac by screenshot and its database.)*
- [x] A project's items are grouped by status, show their priority and labels, and every edit syncs. *(Dragging within and between groups, adding, status, priority, labels and moving between projects, each checked on the Mac after doing it on the emulator.)*
- [x] Two devices reordering the same project's items while offline both keep a consistent order after reconnecting: every device shows the same order, and no item is lost or duplicated. *(`sync-e2e`, and the sort keys' tests.)*
- [x] Two devices adding different labels to the same item while offline both keep both labels. *(`sync-e2e`, and the store's tests, which also cover the same label added on both.)*
- [x] Subtasks can be added to an item, and not to a subtask. *(The store refuses it, tested; a subtask's panel has no subtasks section.)*
- [x] Deleting a project or item hides it on every device; restoring it from Trash brings it back, with a project's items. *(On the emulator with the Mac following, `sync-e2e`, and the store's tests.)*
- [ ] Every action in scope works from the keyboard on macOS, and by touch on the Android emulator. *(By touch: every action, on the emulator, after the phone pass made every control at least 45px. From the keyboard: ⌘K, C, the arrows, Enter, Escape and ⌥↑/⌥↓ were each checked with real key events in the Android app's web view; the rest is reached with Tab. Not yet tried on macOS itself, where sending keystrokes from a script needs Accessibility permission. The phase was closed with this open; trying them on macOS moves to the next phase.)*
- [x] `sync-e2e` covers reordering, labels and deleting, and passes against `wrangler dev`. *(Both devices reordering one list offline end with the same order and every item; different labels added offline are both kept; a project deleted on one disappears on the other and comes back with its items when restored. All 15 checks pass.)*
- [x] Screens on macOS and the Android emulator look like Linear's: the human agrees from screenshots. *(Agreed on 2026-11-30, from screenshots of the Mac and of the emulator's list, item panel and sidebar.)*

## Risks and open questions

- **Dragging on Android** inside the web view may need a library that handles touch (dnd-kit does); ⌥↑/⌥↓ is the fallback.
- **Two devices reordering into the same gap** can make the same sort key; ties are broken by row id, so the order is still the same everywhere, but the tests need to show it.
- **The detail panel's layout** on a narrow phone screen is the part most likely to need a second pass.
- **`sync-e2e` runs in the development space people use**, so it leaves test items in No project and a test project in the Trash (it deletes its own labels). It gets a space of its own once spaces exist.

## Outcome

**The app is usable for real life projects**: projects in a Linear-style sidebar, their items grouped by status with priorities, labels, subtasks and an order you choose, a detail panel, Trash, keyboard shortcuts and a command menu, on macOS and on a phone, all syncing through what the spike proved and working offline. Nine of the ten criteria pass; the keyboard is still to be tried on macOS itself.

**Built:** the common columns, worked out from each row's changes ([ADR-0004](../adrs/0004-derive-the-common-columns-from-each-rows-changes.md)); fractional sort keys, with ties and rows without a key handled; projects, labels, subtasks, deleting and moving between projects in the store; live queries in the app, so every view stays current whoever changed what; the sidebar, the grouped list with dragging, the detail panel, the label picker, Trash, the command menu and shortcuts; and the phone fitting.

**Added at the human's request, beyond the plan:** the macOS top bars as the window's title bar, right-click menus on items and projects, and zoom.

**Learnt:**

- **Dialogs hand focus back when they close**, which twice took it from a field just opened (a new project's name, an item added from the command menu). New projects are now named in the sidebar, and the command menu runs its choice in place of handing focus back.
- **On a phone, every control was under 40px**, the smallest 13px wide, sized for a mouse. Touch screens now get the system's text size and at least 3rem per control and menu row.
- **The Android WebView applies Android's font size setting** to whatever size the page sets, so the app no longer sets one on touch screens. It scales text but not layout, so long titles cut off sooner at large sizes.
- **Android's Back leaves the app** unless the app takes it over, which Tauri allows only wholesale, so the app registers for it only while something it can close is open.
- **The Android emulator reports a mouse**, so it gets right-click menus a real phone doesn't.
- **Smaller ones:** shadcn's utilities beat CSS in Tailwind's base layer; cmdk hides a group whose items don't match the search, even an item marked always shown; selecting a project just made raced its list, and was mistaken for a deleted one.

**Changed from the plan:**

- An item's title is edited in its panel rather than in its row, as in Linear, so a tap on a phone opens the item.
- On a touch screen the text follows the system's size rather than a size the app picks.
- An item moves to another project from its panel (and its right-click menu), with its subtasks.

**Left for later:** trying the keyboard on macOS; renaming, recolouring and deleting labels; emptying the Trash for good; giving `sync-e2e` a space of its own, since for now it leaves test items in the development space; and the app's own icons, for Android's launch screen.

**ADRs:** [0004](../adrs/0004-derive-the-common-columns-from-each-rows-changes.md) (the common columns, worked out from each row's changes).
