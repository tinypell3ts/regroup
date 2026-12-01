# 0025. Put every task and note in a project

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Since the first notes, a task or note could be in no project (`project_id` null), shown as the **Inbox**: where the share menu saved by default, and where anything not yet sorted went. In use it confused more than it helped: a second place beside projects, where things were forgotten. Me's New task already leaves it out. It's early enough that what's in it can go.

Every device keeps the whole space and syncs per field; an older version of the app on another device can still make a task or note with no project until it's updated. A space with no projects (a new one) would have nowhere to put anything.

## Decision

- **Every task and note belongs to a project.** The app never makes one in none, and offers no Inbox.
- **What's in no project goes to the Bin**: each device, as it opens a space, deletes (softly, as any delete) every task and note with no project. That clears today's Inbox and anything an older version adds later. Restoring one puts it in the space's first project (a step, in its task's).
- **`project_id` stays nullable in the schema.** Nothing about the change format, the merge rules or the server changes, so older devices keep syncing.
- **Every space has a project.** A device that has caught up with the server and finds no projects makes **First project**, with an id worked out from the space's id (a UUIDv7 with the space's time and bits from a SHA-256 of its id), so two devices doing it at once write the same row and it merges into one. The last project in a space can't be deleted.

## Alternatives considered

- **Keep the Inbox, renamed** ("Unsorted", "Needs a project") — the same second place under another name.
- **Move what's in it into a project** made for it — keeps things nobody missed; agreed it's early enough to let them go to the Bin, where they can still be restored for 30 days.
- **Make `project_id` required in the schema** — a breaking change for older devices, for nothing the rule doesn't already give.
- **First project made by the Worker** when a space is made — the Worker doesn't write synced rows today; making it on the device keeps the server a judge, not an author.
- **A random id for First project** — two devices opening a new space at once would make two.

## Consequences

- A new space opens with a project to add to; Me's New task and the share menu always have somewhere to put things.
- Until every device is updated, something saved to no project by an older version goes to the Bin when a new version next opens the space; both apps should be updated together.
- First project waits for sync to catch up, so a fresh device doesn't add one to a space whose projects haven't arrived yet.
- Deleting a space's last project is refused, in the store and on screen.
