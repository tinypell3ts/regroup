# 0010. Keep everything that isn't a task as a note

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The design planned three more features for projects and items: documents (rich text, in TipTap), files attached to projects and items, and comments. Looking at how people would use Regroup (a wedding, buying a house, renovating a farm in a few years, writing a book, a big trip), every project is part things to do and part things to know or keep: inspiration saved while scrolling, research in your own words, quotes and contracts, tickets. Some projects are mostly one or the other for a while (The Farm is mostly research now; a trip is mostly dates).

Separate features for documents, links, photos and files would mean several places to look and several ways to add things, for what people think of as one thing: something I'm keeping for this project.

## Decision

- **A project holds two kinds of thing: tasks, and notes.** A note is everything kept that isn't something to do.
- **A note is a card** with a title and any mix of: words (from one line to a long document, in TipTap, synced as a Yjs document, as the shared note already is), a link (shown with its page's title and picture), and, later, photos and files.
- **A note belongs to a project, or to the Inbox** until you know where it goes, as tasks do. Notes are shared with everyone in the space, like everything else; there are no private notes.
- **Notes and tasks connect** rather than nest: a task can be linked to notes (a link table, `note_item`), so "Book the venue" shows the venues being weighed up, and a note can be turned into a task, linked to it.
- **Saving from anywhere** is part of notes: on a phone, Regroup is in the share menu, so a link or text from another app becomes a note in two taps.
- Comments and reactions, when they come, are on notes and tasks alike.

## Alternatives considered

- **Documents, links, files and comments as separate features** — more to learn and more places to look, and each wants its own way of being added and found.
- **Notes as a kind of task** (a task with no status) — mixes what you'll do with what you know, so lists and timelines fill with things that aren't to do.
- **Files attached straight to tasks and projects** — two places for files; attaching them to notes, which link to tasks, keeps one.

## Consequences

- The design's documents, attachments and comments become notes, files on notes, and comments on notes and tasks.
- A project's page gets two tabs, Tasks (with its list and timeline) and Notes (a grid of cards).
- The one shared development document goes: its place is a note.
- Link previews need something to fetch a page's title and picture, which the app's web view can't do across sites; the Worker does it.
