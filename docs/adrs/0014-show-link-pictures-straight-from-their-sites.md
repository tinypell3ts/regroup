# 0014. Show link pictures straight from their sites

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A note made from a link shows the page's title and picture ([ADR-0010](0010-keep-everything-that-isnt-a-task-as-a-note.md)). The app's web view can't read other sites' pages, so the Worker reads each page once, when the note is made, and the note keeps the title and the picture's address. The picture itself still has to come from somewhere every time a card is drawn.

The Worker runs on `workers.dev`, where Cloudflare's free cache doesn't work, and everything has to stay on a free tier.

## Decision

- **The Worker reads a link's page once**, for members of a space only, rate-limited per account, with a short timeout and only the first part of the page, and replies with its title and its picture's address. Nothing is stored on the server.
- **Cards load the picture straight from the site it's on**, with no referrer sent. The app's content security policy allows pictures from any `https:` address.
- A page that won't say (or can't be reached) leaves the note with its link, shown by its address.

## Alternatives considered

- **Fetch pictures through the Worker** — sites never see the device, but every card drawn is a Worker request, and with no cache on `workers.dev` that grows with every card on every device.
- **Keep copies of pictures in R2** — the most private, and pictures work offline and don't vanish when a site changes; it belongs with files on notes (phase 06), where storage and size limits get decided.

## Consequences

- Each picture shown tells its site that a device looked at it, much as opening the link would.
- Pictures need a connection, and go missing if a site moves them; the card falls back to its title.
- Keeping copies in R2 can replace this later without changing notes: the note's `link_image` would point at our copy instead.
