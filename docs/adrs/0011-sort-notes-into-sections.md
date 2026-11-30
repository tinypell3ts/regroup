# 0011. Sort notes into sections

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A project's notes ([ADR-0010](0010-keep-everything-that-isnt-a-task-as-a-note.md)) pile up: a wedding gathers dresses, cakes and flowers; The Farm, research on planning permission, buying at auction and grants. People want to put each in its place and find it there.

Two ways to do that: tags (labels, which tasks already have) or sections within a project. Labels belong to the whole space, so a wedding's "Cakes" would be offered on The Farm too, and tagging asks people to remember to add one, spell it the same each time, and filter to find things again.

## Decision

- **A project's notes are sorted into sections** (`note_section`: a name and an order, in one project), such as Venue, Dresses and outfits, Cake; or Planning permission, Buying at auction, Grants.
- **A note is in one section, or in none**, shown first as **Unsorted**, where new and shared notes land until they're sorted. Notes in the Inbox have no sections.
- Sections are added, renamed, reordered and deleted (a deleted section's notes become unsorted, not deleted); cards are dragged between them.
- **Sections are for notes only.** A project's tasks stay grouped by status. Tasks could join sections later, if that turns out to be wanted.
- Labels stay what they are, marks that cut across (and, later, perhaps on notes too); they aren't how notes are sorted.

## Alternatives considered

- **Tags (labels) on notes** — space-wide, so every project's tags are offered everywhere, and more to keep up; a filter rather than a place.
- **Sections shared by tasks and notes** — Planning permission would hold its research and its to-dos together, but the task list would need a second way to be grouped, which is more to learn. Left for later.
- **Nested sections, or a note in several** — more than a life project needs; a note that fits two places belongs in one and links to the rest.

## Consequences

- The Notes tab shows a project's sections as headings, each with its cards, after Unsorted.
- Saving from the share menu can pick a section as well as a project.
- A section is a synced row like any other; two people adding the same section name offline get two sections, which they can tidy by hand.
