# 0002. Refuse changes stamped far ahead of the server

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

Every change is stamped by a hybrid logical clock, and every device that receives a change moves its own clock up to at least that change's time. That is what keeps an edit made after seeing another ordered after it. The cost is that a clock never moves back: if one device's wall clock is set a year ahead, its first change drags every device's clock a year ahead, and from then on every edit made anywhere is stamped a year in the future. A device whose clock is correct can no longer win a conflict against edits made while the bad clock was syncing, and the damage can't be undone.

Device clocks are usually right (phones and computers set them from the network), but a dead battery, a manual change or a dual-boot machine can leave one far out.

## Decision

- The Durable Object refuses any change whose clock reading is more than one hour ahead of its own clock (`MAX_DRIFT_MS` and `isTooFarAhead` in `packages/core/src/hlc.ts`). The server's clock is the reference: Cloudflare keeps it accurate, and it's the one place every change passes through.
- Devices don't check readings they receive: everything they receive has already passed the server.
- A refused change stays in the device's outbox, and the app tells the person their device's clock is wrong. Once it's fixed, the device stamps its stuck changes again with fresh readings and sends them: they then count as made at that moment, so they can win over edits others made in between, but nothing is lost.
- A clock running behind needs nothing: the hybrid clock already handles it.

## Alternatives considered

- **No check** — simplest, but one bad clock spoils conflict resolution for everyone, permanently.
- **Each device checks what it receives** — a device whose own clock is behind would refuse everything from correct devices.
- **Server stamps every change itself** — removes clock trust entirely, but offline edits would be ordered by when they reached the server, not when they were made, so an edit made offline yesterday could beat one made online today.

## Consequences

- One hour is generous for ordinary drift and time-zone mistakes (clocks are in UTC, so a wrong zone setting doesn't move them).
- Needs a clear message in the app, and a way to see changes stuck in the outbox.
- Re-stamping means a stuck change can overwrite a field someone else changed while it was stuck. That should be rare enough to accept, and it's better than losing the change.
