# 0027. Give each task one person or nobody

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Spaces are shared by a few people, usually two partners, and a shared space needs to show who's doing what, for example with the kids. The data model has planned an `assignee_id` on items since the start, but nothing had built it. Tasks sync field by field, the server doesn't read what's in a change, and each device keeps a list of the space's members that it last heard from the server. The human doesn't like seeing assignees in an app they use alone.

## Decision

- **A task has one person or nobody:** a new synced field, `assignee_id`, holding an account's id or null (schema version 10). Nobody means anyone in the space can do it. On screen this reads as **Anyone**.
- **Someone who isn't in the space reads as nobody.** The field stays as it was, in case they come back. Core's `assigneeOf` decides this from the task and the members.
- **None of it shows in a space with only one member** (`sharesTasks`), and it appears once a second person joins. This is purely a screen rule: the data is the same either way.
- **Steps have no person of their own;** a step belongs to its task's.
- **The Worker doesn't check** that the id belongs to a member. The device reads anyone else as nobody, so a wrong id does no harm.

## Alternatives considered

- **Several people on one task**, as a link table: harder to read on a row, and the main case (something you both do) is served by nobody. Agreed with the human to keep it to one or nobody.
- **Treating nobody as "you" in a solo space and assigning automatically:** a second person joining would then find every task already someone's.
- **Checking membership on the server:** it would need the Worker to read change values, which it doesn't do today, for nothing the device's reading doesn't already cover.

## Consequences

- A task can be given away offline, and two people giving the same task to different people merges like any field: the later edit wins.
- Lists stay uncluttered: a task with nobody shows nothing on its row.
- The server must be on schema version 10 before devices send changes made under it.
- Telling someone they've been given a task needs somewhere for notifications, which doesn't exist yet.
