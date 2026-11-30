# 0012. Link tasks to sections as well as notes

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Tasks and notes connect through links ([ADR-0010](0010-keep-everything-that-isnt-a-task-as-a-note.md)): "Book the venue" links to the notes about the venues. But a project's notes are sorted into sections ([ADR-0011](0011-sort-notes-into-sections.md)), and often a task is about a whole section: everything in Venue, not three particular notes. Linking each note in turn is slow, and a venue saved next week wouldn't be on the task.

## Decision

- **A task links to sections as well as to notes**, through a second link table, `section_item` (a section and a task), next to `note_item`.
- A linked section is live: the task shows whatever notes are in it now, including ones added or moved there later.
- A task's panel lists its sections, each with its notes, then the notes linked one by one.
- Deleting a section leaves its links in place, unseen, so restoring it brings them back; deleting a task or note works the same way.

## Alternatives considered

- **Single notes only** — slow for a section's worth of notes, and the task misses new ones.
- **One link table pointing at a note or a section** — a row with two optional ends is easier to get wrong than two plain link tables.

## Consequences

- Schema 5 gains `section_item`, before it's deployed.
- A note can show on a task twice, once through its section and once linked by itself; the panel shows it once, in its section.
