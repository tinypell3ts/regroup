import type { Note } from "@regroup/core";

// What a note is called wherever it's shown: its title, else its page's
// title, else its link's address.

/** A note's name, or null if it has nothing to go by. */
export function noteName(note: Pick<Note, "title" | "linkTitle" | "linkUrl">): string | null {
  return note.title || note.linkTitle || (note.linkUrl ? addressOf(note.linkUrl) : null);
}

/** A link without its scheme: "example.com/venues/barn". */
export function addressOf(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

/** "example.com" for a link to a page on it; the link itself if it won't read. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
