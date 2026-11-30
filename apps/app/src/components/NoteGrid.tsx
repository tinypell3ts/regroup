import type { Note } from "@regroup/core";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { runCommand } from "@/lib/commands";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = { projectId: string | null; openId: string | undefined; onOpen: (id: string) => void };

// A project's notes (or the Inbox's) as cards: each its title, the start
// of its words and where its link goes.
export function NoteGrid({ projectId, openId, onOpen }: Props) {
  const cards = useStoreQuery(
    async (store) => {
      const notes = await store.notes(projectId);
      return { notes, previews: await store.notePreviews(notes.map((n) => n.id)) };
    },
    [projectId],
  );
  if (!cards) return null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-8">
      <Button data-tap variant="outline" size="sm" className="self-start" title="New note (N)" onClick={() => runCommand("new-note")}>
        <Plus />
        New note
      </Button>
      {cards.notes.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No notes yet. Keep ideas, links and research here.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
          {cards.notes.map((note) => (
            <li key={note.id}>
              <NoteCard note={note} preview={cards.previews.get(note.id)} open={note.id === openId} onOpen={() => onOpen(note.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NoteCard({ note, preview, open, onOpen }: { note: Note; preview: string | undefined; open: boolean; onOpen: () => void }) {
  const title = note.title || note.linkTitle;
  return (
    <button
      type="button"
      data-note-card
      onClick={onOpen}
      className={cn(
        "flex h-40 w-full flex-col gap-1.5 overflow-hidden rounded-lg border bg-card p-3 text-left hover:border-ring/60 focus-visible:border-ring focus-visible:outline-none",
        open && "border-ring",
      )}
    >
      <span className={cn("line-clamp-2 shrink-0 font-medium", !title && "text-muted-foreground")}>{title || "Untitled"}</span>
      {preview && <span className="line-clamp-5 min-h-0 whitespace-pre-line text-muted-foreground">{preview}</span>}
      {note.linkUrl && <span className="mt-auto shrink-0 truncate text-xs text-muted-foreground">{hostOf(note.linkUrl)}</span>}
    </button>
  );
}

// "example.com" for a link to a page on it; the link itself if it won't read.
function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
