# Words

Regroup is for people organising their lives, not for engineers or project managers, so what it shows people is in everyday words. The code keeps its own names (`item`, `item_dependency`, `backlog`); this is what each is called on screen. Anything people see uses these words, and a new one goes here before it ships.

British English throughout: colour, bin, organise.

## Things

| On screen | In the code | Notes |
|---|---|---|
| **Task** | item | New task, Delete task, Find a task |
| **Step** | subtask (an item with a parent) | "Steps" in the task's panel |
| **Description** | a task's or a project's words: a Yjs document named by its id ([ADR-0013](adrs/0013-give-tasks-a-description.md), [ADR-0023](adrs/0023-give-projects-a-photo-and-a-description.md)) | "Add a description…" |
| **Photo**, on a project | `image_hash` and `image_preview_hash`; without one, the project's first letter on a colour of its own | Add a photo, Change photo, Remove photo; "… isn't a photo", "That photo couldn't be added. Try again." |
| **Project** | project (`kind` project, or none) | Something with a finish line. A project's page: its photo, title, description and its status, dates and what it waits on as pills. "Untitled project" |
| **Area** | project with `kind` area ([ADR-0026](adrs/0026-keep-areas-and-projects-in-one-table.md)) | Something kept up with and never finished, such as everyday life, the kids or the home: no status, dates, waiting on or timeline. **Areas** above **Projects** in the sidebar; New area, Turn into an area, Turn into a project, Delete area, "Untitled area". Every task and note is in an area or project |
| "Pick a project" | a project picker with none chosen yet, for a moment before a space's first project arrives | |
| **Everyday** | the area a space starts with (`firstProjectId`, `FIRST_AREA_NAME`) | "A space needs at least one area or project.", when the last one is deleted |
| **Space** | space | A group of projects shared by its members, such as "Us" or "Me" |
| **Bin** | Trash (soft-deleted rows) | Deleted things, which can be restored for 30 days; "Kept for 30 days". Each shows where it was under its name: "In Life Admin", "With its tasks and notes"; **Restore** |
| **Label** | label | |
| **Note** | note: a card of words, a link and (later) files; everything kept that isn't a task ([ADR-0010](adrs/0010-keep-everything-that-isnt-a-task-as-a-note.md)) | New note, Delete note, Find a note; "Write something…" |
| **Tasks**, **Notes** | a project's two tabs | Show tasks, Show notes |
| **Section** | `note_section`: a group of a project's notes, such as Cake or Planning permission ([ADR-0011](adrs/0011-sort-notes-into-sections.md)) | New section, Delete section, Move up, Move down; "Untitled section" |
| **Unsorted** | notes in no section (`section_id` null) | "New notes land here."; an empty section: "Drag notes here." |
| **Files** | a note's attachments: photos and other files | Add files, Take a photo, Remove; "Not saved online yet"; "… isn't here yet: it arrives once it's saved online."; "Nothing on this device opens …" |
| **Comments** | `comment` rows on a task or note | "Leave a comment…", Send, Edit, Delete, Save, Cancel; "You", "just now, edited"; someone else by the start of their email, and everyone by their initials in a circle of their own colour |
| **New comments** | others' comments newer than the latest seen on this device (`unseen`) | a dot on a task's row or a note's card |
| **Reactions** | `reaction` rows: 👍 ❤️ 😂 🎉 👀 🙏 | Add a reaction; "🎉 2, yours" |
| **Link** | a note's `link_url`, shown with its page's title and picture (`link_title`, `link_image`), or its address | Paste or drag a link in to make a note |
| **Notes**, on a task; **Tasks**, on a note | `note_item` and `section_item` links | Link a note or section, Link a task, Unlink; a task linked to a note's section shows "through its section" |
| **Make a task** | `makeTask`: a task from a note, linked to it | Make a task from this note |
| **Save to notes** | the phone's share menu, making a note (`SaveToRegroup`) from a link, words, or photos and PDFs; "2 photos", "3 files" | Then the project, the section and the title |

## You and the people you share with

| On screen | In the code |
|---|---|
| **What's on** | where the app opens (`WhatsOnView`; the view's code name is still `me`): "Good morning, Andy", "Good afternoon", "Good evening"; "Nothing on today. What's due soon, and what you choose to do today, shows here." |
| **Today**, then **Coming up**: **This week**, **Later** | `whatsOn`: Today is what's overdue (its day in red) or due today, then what's been picked for today, with no label of its own; Coming up is what's due in the next seven days, then after that |
| **Everyone**, **Just me** (read out as "Whose day") | in a shared space only: everyone's tasks and picks, or yours and Anyone's tasks and your own picks; remembered on the device |
| **New task**, from the round **+** on What's on (read out as "New task") | `AddTask`: "Task title", "Add a description…", **Today** (on to start with: picked for today), **Due** only if you give it a day, and the area or project; **Add task**. Added To do, at the end of its list |
| **Do today**, **Not today** | `pick` and `unpick`: a task picked for your today (`today_pick`), from its menu, the sun on its page, Search or D; swiping left on What's on. A small sun marks it in its project's list. In a shared space, picking one that's Anyone's makes it yours |
| **Choose for today** | `ChooseForToday` and `todayChoices`: a sheet (a panel on the Mac) of **Suggested** ("From yesterday", "Doing", "Due Fri"), then each area's and project's tasks; **Find a task**; a tap ticks or unticks; "3 for today"; **Done**. On What's on and in Search |
| **"2 from yesterday"**, **"2 from Friday"**, with **Keep all** and **Choose** | `leftoversOf` and `leftoverDayName`: your unfinished picks from the last day you picked, at the top of What's on; Choose lets go of any left unticked |
| **Swipe right** to mark a task done, on a touch screen | `useSwipe` and `swipeDone`: past a third of the row, mostly sideways |
| **"Done · Undo"**, with the task's title, for five seconds | a task done on What's on; Undo puts back its old status |
| **Who's doing it**, on a task in a shared space: **Anyone**, **You**, or someone by name | `assignee_id`, one member or none ([ADR-0027](adrs/0027-give-each-task-one-person-or-nobody.md)); `assigneeOf`, `sharesTasks` | **Give to…** in a task's menu and Search (A); their photo or initials at the end of its row. Nothing about it shows in a space with only you in it |
| **Your profile** | your account's `name` and `photo_hash`: "Everyone in your spaces sees your name and photo."; Your name; Add a photo, Change photo, Take a photo, Remove photo; Done |
| A person's name, else the start of their email; their photo, else their initials | `nameOf`, `Avatar` |
| "That photo can't be read on this device. Try another.", "That photo is too big. Try another." | a photo the web view can't draw, or still over 200 KB as a small square |
| "Names can be up to 60 characters", "That photo is too big", "That photo didn't arrive whole. Try again.", "There's no such photo" | the Worker refusing a profile change or a photo |

## Getting around

| On screen | In the code |
|---|---|
| **Breadcrumbs**: "Garden › Planting › Buy seeds", each a link back (read out as "Where you are") | `Breadcrumbs`, in the top bar of a task's or note's page |
| "This task has been deleted.", "This note has been deleted.", "Deleted task", "Deleted note" | a task or note open when it's deleted, here or on another device |
| **Comment actions** (read out), holding Edit and Delete | the ⋯ menu on your own comment |

## Statuses

| On screen | Stored | |
|---|---|---|
| **Someday** | `backlog` | |
| **To do** | `todo` | |
| **Doing** | `in_progress` | |
| **Done** | `done` (and `cancelled`, from before it was dropped) | [ADR-0009](adrs/0009-drop-the-cancelled-status.md) |
| Projects: **Planned**, **Underway**, **Paused**, **Done** | `planned`, `in_progress`, `paused`, `completed` (and `cancelled`, read as done) | |
| Priority: **Urgent**, **High**, **Medium**, **Low**, **None** | 1 to 4, and 0 | **No priority** on a task's page, where it stands without its name beside it |

## Dates and the timeline

| On screen | In the code |
|---|---|
| **Start**, **Due** (**Start date**, **Due date** on a task's page before one is set) | `start_date`, `due_date` |
| **Key date** | a milestone (`is_milestone`): a single day, its due date |
| **Today**, **Tomorrow**, **Yesterday**, **Fri**, **15 Mar**, **15 Mar 2028** | a task's day on its row, everywhere (`formatRowDay`): the weekday for the rest of the coming week, the year only when it isn't this one; "Due tomorrow" in a sentence. On What's on, a task due today shows no day, being under Today |
| **Finish by** | a project's `target_date` |
| **No date yet** | unscheduled: "Drag one onto a day to schedule it.", or on a touch screen "Press and hold one, then drag it onto a day." |
| **Timeline**, **List**; zoom **Weeks**, **Months**, **Year** | the project's views; zooms `weeks`, `months`, `quarters` |
| **Timeline**, in the sidebar | the space timeline: every project |

## Waiting on things

| On screen | In the code |
|---|---|
| **Waiting on** | blocked by (what a task's dependencies are on) |
| **Holding up** | blocking (what depends on it) |
| **Waiting** | blocked (`isBlocked`) |
| "Starts before the thing it's waiting on is finished" | a conflict |
| **Move later tasks back** | shift dependants (`resolveConflicts`) |
| "Waiting on each other" | a loop of dependencies |

## Accounts, sharing and saving

| On screen | In the code |
|---|---|
| **Sign-up code** | the sign-up key (`SIGNUP_KEY`) |
| **Invite code** | an invite |
| **Up to date**, **Saving…**, **Connecting…**, **Offline: saved on this device** | sync status synced, syncing, connecting, offline |
| **Saved online** / **not saved online yet** | acknowledged by the server / waiting in the outbox |
| **Search** | the command menu: finds projects, tasks and notes by title |
| **Theme**: **Black**, **White**, **Peach**, **Rose**, **Lavender**, **Sky**, **Mint**, **Lemon** | a device's theme (`lib/theme.ts`): the dark tokens, the light ones, or a gradient of two hues | Theme…, Theme: Black, Theme: Peach, Theme: Peach, dark; Light, Dark; Your own: First colour, Second colour; "How Regroup looks on this device. Your other devices keep their own." |
| "Can't connect right now. Check your internet and try again." | the server couldn't be reached |
| "That file is too big: files can be up to 25 MB", "barn.mov is too big: files can be up to 25 MB" | a file over `MAX_FILE_BYTES` |
| "This space is full: it holds up to 2 GB of files" | a space past `MAX_SPACE_BYTES` |
| "That file didn't arrive whole. Try again." | its content didn't match its hash |
| "You've been signed out" | the session ended or expired |
