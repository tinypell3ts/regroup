import { useState } from "react";
import { linkIn, type LocalStore } from "@regroup/core";
import { ExternalLink, Trash2 } from "lucide-react";
import { InlineText } from "@/components/InlineText";
import { ProjectPicker } from "@/components/ProjectPicker";
import { Comments } from "@/components/Comments";
import { FullPage, Gone } from "@/components/FullPage";
import { NoteFiles } from "@/components/NoteFiles";
import { NoteTasks } from "@/components/NoteTasks";
import { Reactions } from "@/components/Reactions";
import { SectionPicker } from "@/components/SectionPicker";
import { SharedDoc } from "@/components/SharedDoc";
import { change } from "@/lib/change";
import { useDoc } from "@/lib/doc";
import { linkNote } from "@/lib/link-notes";
import { noteName } from "@/lib/note-names";
import { openLink } from "@/lib/open-link";
import { useStoreQuery } from "@/lib/use-store-query";
import { takeJustMade } from "@/lib/just-made";
import { projectName } from "@/lib/project-name";

type Props = {
  noteId: string;
  onOpenTask: (id: string) => void;
  /** Goes back to a project (or Me, for a note in none), and to one of its sections if given. */
  onOpenProject: (id: string | null, sectionId?: string) => void;
  onClose: () => void;
};

// One note in full, filling the main area: where it is in the top bar,
// its title, its words, photos and files, tasks and comments down the
// middle, and which project (and section) it's in and its link at the
// side.
export function NoteDetail({ noteId, onOpenTask, onOpenProject, onClose }: Props) {
  const note = useStoreQuery((store) => store.note(noteId), [noteId]);
  // Read once, on opening: whether this is the note just made here.
  const [justMade] = useState(() => takeJustMade(noteId));
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  const doc = useDoc(noteId);
  const sections = useStoreQuery(async (store) => {
    const projectId = (await store.note(noteId))?.projectId;
    return projectId ? store.noteSections(projectId) : [];
  }, [noteId]);
  const project = projects.find((p) => p.id === note?.projectId);
  const section = sections?.find((s) => s.id === note?.sectionId);

  const crumbs = [
    { label: project ? projectName(project) : "What's on", onClick: () => onOpenProject(project?.id ?? null) },
    ...(project && section ? [{ label: section.name || "Untitled section", onClick: () => onOpenProject(project.id, section.id) }] : []),
    { label: note ? noteName(note) || "Untitled" : "Deleted note" },
  ];
  if (!note) return <Gone crumbs={crumbs}>This note has been deleted.</Gone>;

  return (
    <FullPage
      crumbs={crumbs}
      actions={
        <button
          type="button"
          data-tap
          aria-label="Delete note"
          title="Delete note"
          onClick={() => {
            onClose();
            void change((store) => store.remove("note", note.id));
          }}
          className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </button>
      }
      title={
        <InlineText
          key={note.id}
          aria-label="Title"
          value={note.title}
          placeholder={note.linkTitle || "Untitled"}
          // A note just made here has nothing yet: start with its title.
          autoFocus={justMade}
          onSave={(title) => {
            // A link typed or pasted as a new note's title becomes its link.
            const url = note.linkUrl === null ? linkIn(title) : undefined;
            if (url !== undefined) void linkNote(note.id, url);
            else void change((store) => store.edit("note", note.id, { title }));
          }}
          className="-mx-1.5 w-[calc(100%+0.75rem)] text-2xl font-semibold pointer-coarse:min-h-12"
        />
      }
      properties={
        <>
          <dt className="text-muted-foreground">Project</dt>
          <dd>
            <ProjectPicker value={note.projectId} projects={projects} onChange={(id) => void change((store) => store.moveNote(note.id, id))} />
          </dd>
          {sections && sections.length > 0 && (
            <>
              <dt className="text-muted-foreground">Section</dt>
              <dd>
                <SectionPicker value={note.sectionId} sections={sections} onChange={(id) => void change((store) => toSection(store, note.id, note.projectId, id))} />
              </dd>
            </>
          )}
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
        </>
      }
    >
      <div className="-mt-2 min-h-40">{doc && <SharedDoc key={note.id} doc={doc} label="Note" placeholder="Write something…" className="min-h-40" />}</div>
      <Reactions ownerType="note" ownerId={note.id} />
      <NoteFiles note={note} />
      <NoteTasks note={note} onOpenTask={onOpenTask} />
      <Comments ownerType="note" ownerId={note.id} />
    </FullPage>
  );
}

// Into a section (or Unsorted), at the end of its notes.
async function toSection(store: LocalStore, noteId: string, projectId: string | null, sectionId: string | null): Promise<void> {
  const there = (await store.notes(projectId)).filter((n) => n.sectionId === sectionId && n.id !== noteId);
  await store.placeNote(noteId, sectionId, there.length);
}
