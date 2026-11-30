import { linkIn } from "@regroup/core";
import { previewLink } from "./account";
import { change } from "./change";
import { currentSpaceId } from "./store";

// Notes made from links: the note is saved at once, with its link, and
// its page's title and picture follow if the Worker can read them.
// Offline, or for a page that won't say, the card shows the address.

/** Gives a note a link, and fills in its page's title and picture when they arrive. */
export async function linkNote(noteId: string, url: string): Promise<void> {
  await change((store) => store.edit("note", noteId, { link_url: url }));
  const spaceId = currentSpaceId();
  if (!spaceId) return;
  try {
    const { title, image } = await previewLink(spaceId, url);
    if (title !== null || image !== null) await change((store) => store.edit("note", noteId, { link_title: title, link_image: image }));
  } catch {
    // Offline, or the server couldn't be reached: the note keeps its link.
  }
}

/** A new note in a project (or the Inbox) from a link. */
export async function makeLinkNote(projectId: string | null, url: string): Promise<string> {
  const id = await change((store) => store.addNote(projectId));
  void linkNote(id, url);
  return id;
}

/** The link a paste or a drop holds, if that's all it holds. */
export function linkFrom(data: DataTransfer): string | undefined {
  const listed = data
    .getData("text/uri-list")
    .split(/\r?\n/)
    .find((line) => line !== "" && !line.startsWith("#"));
  return linkIn(listed ?? "") ?? linkIn(data.getData("text/plain"));
}
