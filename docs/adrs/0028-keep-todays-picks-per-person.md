# 0028. Keep today's picks per person

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Me becomes What's on, whose Today follows GTD's split. One part is what has to happen today, because it's overdue or due today. The other is what you choose to do today, chosen on the day rather than booked ahead on a calendar, where plans slip and the calendar stops being trusted. Two people share a space and its tasks, but each has their own day. In a shared space each should see the other's choices, but never have them mixed into their own. A choice isn't a promise: one left unfinished is offered again the next day and then let go, never shown as late.

## Decision

- **A pick is a row of its own:** a new synced table, `today_pick`, holding a task and a day (schema version 11). Who picked it is the row's `created_by`, worked out from its changes like every row's, so nothing new is synced to say who. Taking a pick back deletes the row, softly like any delete.
- **Your Today holds your picks.** In a shared space, Everyone shows everyone's picks with who made them, and Just me shows yours. A task that's both due and picked shows once, as due.
- **In a shared space, picking a task that's nobody's makes it yours,** in the same moment. A task that's already someone's stays theirs.
- **What's left over is worked out, not stored:** your unfinished picks from the last day before today that you picked anything. Keeping one picks it for today; letting it go deletes the old pick. When a newer day's picks arrive, older leftovers stop being offered.
- **The rules are pure, in core** (`whatsOn`, `leftoversOf`, `todayChoices`, `claimsOnPick`), so every device groups the page the same way.

## Alternatives considered

- **A "today" date field on the task:** two people sharing a task would overwrite each other's day.
- **A "do on" day chosen ahead:** this is the calendar's problem again, as plans slip into a list of misses. Choosing on the day is enough for now.
- **Clearing picks each night, or keeping them until done:** the first loses what you meant to do, and the second lets Today quietly fill up. Offering yesterday's once is the middle way the human chose.

## Consequences

- Picks accumulate one row per task per day. Devices read only recent days, and the Bin's 30-day sweep isn't needed for them, because a pick is only ever read for today and the latest day before it.
- The day is the device's own calendar day, so a pick made late at night while travelling belongs to the day the device thinks it is.
- The server must be on schema version 11 before devices send changes made under it. Older versions skip the table, so they show no picks and leave them alone.
