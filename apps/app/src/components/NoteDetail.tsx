import { linkIn, type LocalStore } from "@regroup/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink, Trash2, X } from "lucide-react";
import { InlineText } from "@/components/InlineText";
import { ProjectPicker } from "@/components/ProjectPicker";
import { NoteFiles } from "@/components/NoteFiles";
import { NoteTasks } from "@/components/NoteTasks";
import { SectionPicker } from "@/components/SectionPicker";
import { SharedDoc } from "@/components/SharedDoc";
import { DragSpace } from "@/components/TopBar";
import { change } from "@/lib/change";
import { useDoc } from "@/lib/doc";
import { linkNote } from "@/lib/link-notes";
import { useStoreQuery } from "@/lib/use-store-query";

type Props = { noteId: string; onOpenTask: (id: string) => void; onClose: () => void };

// One note in full: its title, its words, which project (and section)
// it's in, its photos and files, and its tasks.
export function NoteDetail({ noteId, onOpenTask, onClose }: Props) {
  const note = useStoreQuery((store) => store.note(noteId), [noteId]);
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  const doc = useDoc(noteId);
  const sections = useStoreQuery(async (store) => {
    const projectId = (await store.note(noteId))?.projectId;
    return projectId ? store.noteSections(projectId) : [];
  }, [noteId]);
  const project = projects.find((p) => p.id === note?.projectId);

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        // Escape in the title undoes the typing, and in the words leaves
        // them; anywhere else it closes the panel.
        if (e.key !== "Escape" || e.target instanceof HTMLInputElement) return;
        if (e.target instanceof HTMLElement && e.target.isContentEditable) e.target.blur();
        else onClose();
      }}
    >
      <header data-tauri-drag-region data-title-bar className="flex h-[44px] shrink-0 items-center gap-1 border-b px-3 text-muted-foreground">
        <span className="truncate">{project?.title || "Inbox"}</span>
        <DragSpace />
        {note && (
          <button
            type="button"
            data-tap
            aria-label="Delete note"
            title="Delete note"
            onClick={() => {
              onClose();
              void change((store) => store.remove("note", note.id));
            }}
            className="grid size-7 place-items-center rounded hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </button>
        )}
        <button type="button" data-tap aria-label="Close" onClick={onClose} className="grid size-7 place-items-center rounded hover:bg-muted hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>

      {note ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <InlineText
            key={note.id}
            aria-label="Title"
            value={note.title}
            placeholder={note.linkTitle || "Untitled"}
            // A note just made has nothing yet: start with its title.
            autoFocus={!note.title && !note.linkUrl}
            onSave={(title) => {
              // A link typed or pasted as a new note's title becomes its link.
              const url = note.linkUrl === null ? linkIn(title) : undefined;
              if (url !== undefined) void linkNote(note.id, url);
              else void change((store) => store.edit("note", note.id, { title }));
            }}
            className="-mx-1.5 w-[calc(100%+0.75rem)] text-lg font-medium"
          />
          <dl className="grid grid-cols-[6rem_1fr] items-center gap-x-3 gap-y-2">
            <dt className="text-muted-foreground">Project</dt>
            <dd>
              <ProjectPicker value={note.projectId} projects={projects} onChange={(id) => void change((store) => store.moveNote(note.id, id))} />
            </dd>
            {note.linkUrl && (
              <>
                <dt className="text-muted-foreground">Link</dt>
                <dd className="min-w-0">
                  <button
                    type="button"
                    data-tap
                    title={note.linkUrl}
                    onClick={() => openLink(note.linkUrl)}
                    className="flex h-7 max-w-full items-center gap-1.5 rounded px-1.5 hover:bg-muted"
                  >
                    <span className="truncate">{note.linkTitle || note.linkUrl}</span>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                </dd>
              </>
            )}
            {sections && sections.length > 0 && (
              <>
                <dt className="text-muted-foreground">Section</dt>
                <dd>
                  <SectionPicker value={note.sectionId} sections={sections} onChange={(id) => void change((store) => toSection(store, note.id, note.projectId, id))} />
                </dd>
              </>
            )}
          </dl>
          <div className="min-h-40">{doc && <SharedDoc key={note.id} doc={doc} label="Note" placeholder="Write something…" className="min-h-40" />}</div>
          <NoteFiles note={note} />
          <NoteTasks note={note} onOpenTask={onOpenTask} />
        </div>
      ) : (
        <p className="p-4 text-muted-foreground">This note has been deleted.</p>
      )}
    </div>
  );
}


// Into a section (or Unsorted), at the end of its notes.
async function toSection(store: LocalStore, noteId: string, projectId: string | null, sectionId: string | null): Promise<void> {
  const there = (await store.notes(projectId)).filter((n) => n.sectionId === sectionId && n.id !== noteId);
  await store.placeNote(noteId, sectionId, there.length);
}

// In the browser (or the site's own app on a phone): only web addresses.
function openLink(url: string | null): void {
  if (url === null || !/^https?:\/\//i.test(url)) return;
  openUrl(url).catch((e: unknown) => console.error("opening a link:", e));
}
