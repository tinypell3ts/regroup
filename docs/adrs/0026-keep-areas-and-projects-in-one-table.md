# 0026. Keep areas and projects in one table

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Day to day, Regroup is used mostly for life admin, the kids and the home. These are things you keep up with and never finish, and a project's status, finish-by date and timeline fit them badly: "Life admin" marked Underway looks unfinished forever. GTD calls them areas of focus, beside projects, which have a finish line. The human agreed to have both, side by side rather than one inside the other, and asked whether the schema should be rethought while there's little data.

Tasks, notes and sections all point at a project (`project_id`). Each device keeps the whole space and syncs field by field, an older version skips fields it doesn't know (`SYNCED_FIELDS`), and the server keeps whatever it's sent.

## Decision

- **An area is a project with `kind` set to `area`.** It's one new synced field on the `project` table. A missing or unknown value reads as a project, so every row from before is one. This is schema version 9.
- **An area doesn't use a project's status, dates or links,** but they stay stored. Turning an area back into a project brings them back. The screens hide them, and the space timeline and its scheduling leave areas out.
- **A space starts with an area, Everyday,** made as First project was, with the same id worked out from the space's. The last-one rule counts areas and projects together.
- **The code keeps the name `project`** for both. On screen they're Area and Project.

## Alternatives considered

- **Two tables, one for areas and one for projects:** every task, note and section would have to say which table it points at, as comments do. Turning one into the other would mean moving a row and re-pointing everything in it, which conflicts with offline edits on another device. And the photo, description, order, Bin and sections would all be written twice.
- **Renaming `project` in the code to something neutral:** people would see no difference. And an older version would skip every change to a table it doesn't know, so a device that hadn't updated would quietly lose all of them.
- **Areas holding projects** (Area › Project › Task): one more level to go through for everything. A link from a project to an area can come later if wanted.

## Consequences

- Turning a project into an area, or an area into a project, is one edit that merges like any other.
- An older version shows an area as an ordinary project and may set its status. That's harmless, because the status stays hidden while it's an area. Both apps should still be updated together.
- The server must be on schema version 9 before devices send changes made under it.
- Anything that lists projects has to decide whether it means projects, areas or both.
