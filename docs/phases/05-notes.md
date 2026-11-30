# Phase 05. Notes

- **Status:** In progress
- **Started:** 2026-11-30
- **Finished:** —

## Goal

Give every project a place for what you keep as well as what you do: **notes**, cards of words and links ([ADR-0010](../adrs/0010-keep-everything-that-isnt-a-task-as-a-note.md)), shown as a grid beside the project's tasks, saved from your phone's share menu in a couple of taps, and linked to the tasks they're about. Each task gets a description and its linked sections and notes, so everything about it is in one place. A wedding's inspiration, The Farm's research on auctions and planning, a book's characters, a trip's restaurants.

It comes now because tasks, dates and timelines are done (phase 04), and most real projects are half things to know or keep, which the app has no place for yet.

## Scope

**In**, in the order it's built:

1. **Notes in the store:** a synced `note` table (a title, which project it's in or the Inbox, which section, a link with its page's title and picture, its order), `note_section` for a project's sections ([ADR-0011](../adrs/0011-sort-notes-into-sections.md)), and links from tasks to notes (`note_item`) and to whole sections (`section_item`, [ADR-0012](../adrs/0012-link-tasks-to-sections-as-well-as-notes.md), decided 2026-11-30), as a new schema version, deployed to the Worker first. Notes go to the Bin and come back like tasks. Table-driven tests.
2. **A note's words, and a task's description:** a TipTap document per note and per task ([ADR-0013](../adrs/0013-give-tasks-a-description.md), decided 2026-11-30), synced as Yjs as the shared note already is, so two people writing at once merge, and edits made offline merge when back online, including for notes and tasks not open since. A task's description is at the top of its panel. The one shared development note goes.
3. **The Notes tab:** a project's page has two tabs, **Tasks** (its list and timeline, as now) and **Notes**, a grid of cards, each with its title, the start of its words and its link's picture. **New note** (and a key for it, in Search too), opening it to write; the Inbox shows its notes as well as its tasks. Notes can be reordered by dragging, and moved to another project or the Inbox.
4. **Sections** ([ADR-0011](../adrs/0011-sort-notes-into-sections.md), decided 2026-11-30): a project's Notes tab shows its notes in sections (Venue, Dresses and outfits, Cake; or Planning permission, Buying at auction, Grants), each a heading with its cards, after **Unsorted**, where new notes land. **+ Section** adds one; sections are renamed, reordered and deleted (their notes become unsorted); cards are dragged between them, by press and hold on a phone.
5. **Links:** pasting a web address (or dragging one in, on the Mac) makes a note with that link, and the Worker fetches the page's title and picture for its card. A site that won't give them still keeps the link, with its address as the title. The rules for reading a page's title and picture are pure and tested in core.
6. **Save to Regroup** on Android: Regroup is in the share menu for links and text. Sharing to it opens a small screen to pick the project (or the Inbox), a section if you like, and change the title, and saves the note.
7. **Notes and tasks:** a task's panel lists its linked sections, each with the notes in it now, then its linked notes, and links more; a note lists its tasks; **Make a task** turns a note into a task linked to it.
8. **Finding notes:** Search (⌘K) finds notes by title, beside projects and tasks.
9. **The words:** the glossary has Note, Notes, Section, Unsorted, Save to Regroup; anything new goes there first.

**Out:**

- **Photos and files on notes:** phase 06, with R2 and a size limit to decide.
- **Comments and reactions:** later, on notes and tasks alike.
- **Private notes:** notes are shared with the space, like everything else (decided 2026-11-30).
- **Saving from other apps on the Mac** (a share extension) or a browser extension: on the Mac, paste or drag a link in.
- **Sections for tasks:** tasks stay grouped by status; they could join sections later.
- **Searching inside a note's words:** Search finds titles for now.
- **Keeping copies of link pictures:** a card shows the picture from the site it came from.

## Acceptance criteria

- [ ] `bun run check` passes, with tests for notes in the store (making, moving, sections, the Bin, links from tasks to notes and sections, making a task from one) and for reading a page's title and picture.
- [ ] A note can be made in a project or the Inbox, written in, and seen on the other device; two people writing in one note at once both keep their words, and words written offline arrive once back online, even if the note isn't opened again.
- [x] A project's Notes tab shows its notes as cards with their titles, the start of their words and their links' pictures; they can be reordered and moved.
- [x] Notes can be sorted into a project's sections, which can be added, renamed, reordered and deleted (leaving their notes unsorted), and cards dragged between them, on the Mac and a phone.
- [x] Pasting a link makes a note with the page's title and picture for an ordinary site, and with the address for one that won't say.
- [ ] On an Android phone, sharing a link from another app to Regroup makes a note in the chosen project or the Inbox, which then shows on the Mac.
- [ ] A task has a description, written and synced like a note's words.
- [ ] A task can be linked to notes and to whole sections, showing a section's notes as they are now (including ones added later); a note shows its tasks; a note can be made into a task.
- [ ] A deleted note goes to the Bin and comes back with its words.
- [ ] Search finds notes by their titles.
- [x] Fetching link previews stays well inside the free plan's limits, and only signed-in members can use it.

## Risks and open questions

- **Android's share menu in Tauri:** an app has to declare it takes shared links (an intent filter) and pass what it's given to the web view, which needs a little Kotlin in `MainActivity` and a way to tell the app. Proved: a JavaScript bridge added as the web view is made, and an event for an open app.
- **Link previews:** some sites (Instagram, TikTok, Facebook) give little to a server that isn't signed in, so their cards may only show the address. Fetching pages from the Worker also needs limits, so it can't be used to fetch anything for anyone: members only, rate-limited, small pages, a short timeout.
- **Pictures from other sites** mean the content security policy has to allow images from anywhere, and each picture shown tells its site the device saw it. Decided 2026-11-30: shown straight from their sites for now ([ADR-0014](../adrs/0014-show-link-pictures-straight-from-their-sites.md)); keeping copies in R2 can come with files.
- **Words written offline in a note or task not opened since** have to reach the server without it being opened: the app attaches every document it has words for when it connects, which is a message per note or described task. Fine for hundreds; to watch.
- **The Notes tab's grid on a phone:** two narrow columns or one; to try both.

## Outcome

Filled in when the phase ends.
