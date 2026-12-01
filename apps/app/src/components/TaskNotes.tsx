import type { Item, Note, NoteSection, Project } from "@regroup/core";
import { LayoutList, StickyNote } from "lucide-react";
import { useState } from "react";
import { AddLink, LinkedList, type Linked } from "@/components/Links";
import { change } from "@/lib/change";
import { noteName } from "@/lib/note-names";
import { useStoreQuery } from "@/lib/use-store-query";
import { projectName } from "@/lib/project-name";

type Props = { item: Item; onOpenNote: (id: string) => void };

// A task's notes: whole sections linked to it, each showing the notes in
// it now, then notes linked one by one. Any note or section in the space
// can be linked; those in the task's own project come first.
export function TaskNotes({ item, onOpenNote }: Props) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const found = useStoreQuery(
    async (store) => {
      const [sections, notes, allNotes, allSections, projects] = await Promise.all([
        store.taskSections(item.id),
        store.taskNotes(item.id),
        store.allNotes(),
        store.allSections(),
        store.projects(),
      ]);
      return { sections, notes, allNotes, allSections, projects };
    },
    [item.id],
  );
  if (!found) return null;
  const { sections, notes, allNotes, allSections, projects } = found;

  // Where something is, unless it's in the task's own project.
  const placeOf = (projectId: string | null) => (projectId === item.projectId ? undefined : placeName(projects, projectId));
  const asSection = (section: NoteSection): Linked => ({ id: section.id, title: section.name || "Untitled section", icon: SECTION_ICON, finished: false, place: placeOf(section.projectId) });
  const asNote = (note: Note): Linked => ({ id: note.id, title: noteName(note) ?? "Untitled", icon: NOTE_ICON, finished: false, place: placeOf(note.projectId) });

  const linkedSections = new Set(sections.map((s) => s.id));
  // A note in a linked section shows there, not again on its own.
  const single = notes.filter((n) => n.sectionId === null || !linkedSections.has(n.sectionId));
  const singleIds = new Set(single.map((n) => n.id));
  const ownFirst = (a: { projectId: string | null }, b: { projectId: string | null }) => Number(b.projectId === item.projectId) - Number(a.projectId === item.projectId);
  const candidates = [
    ...allSections.filter((s) => !linkedSections.has(s.id)).sort(ownFirst).map(asSection),
    ...allNotes.filter((n) => !singleIds.has(n.id) && (n.sectionId === null || !linkedSections.has(n.sectionId))).sort(ownFirst).map(asNote),
  ];
  const sectionIds = new Set(allSections.map((s) => s.id));

  return (
    <section aria-label="Notes" className="flex flex-col gap-1">
      <h3 className="font-medium">Notes</h3>
      {sections.map((section) => (
        <div key={section.id} className="flex flex-col">
          <LinkedList
            shown={[asSection(section)]}
            // A section's name folds its notes away, and back.
            onOpen={() => setFolded((was) => (was.has(section.id) ? new Set([...was].filter((id) => id !== section.id)) : new Set([...was, section.id])))}
            onRemove={() => void change((store) => store.unlinkSection(section.id, item.id))}
            removeLabel={(name) => `Unlink ${name}`}
          />
          <ul hidden={folded.has(section.id)} className="ml-6 flex flex-col border-l pl-2">
            {allNotes
              .filter((n) => n.sectionId === section.id)
              .map((note) => (
                <li key={note.id}>
                  <button type="button" onClick={() => onOpenNote(note.id)} className="flex min-h-7 w-full items-center gap-2 truncate rounded px-1 text-left hover:bg-muted/40 pointer-coarse:min-h-11">
                    {NOTE_ICON}
                    <span className="min-w-0 truncate">{noteName(note) ?? "Untitled"}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
      <LinkedList shown={single.map(asNote)} onOpen={onOpenNote} onRemove={(note) => void change((store) => store.unlinkNote(note.id, item.id))} removeLabel={(name) => `Unlink ${name}`} />
      <AddLink
        label="Link a note or section"
        find="Find a note or section"
        candidates={candidates}
        onPick={(picked) => void change((store) => (sectionIds.has(picked.id) ? store.linkSection(picked.id, item.id) : store.linkNote(picked.id, item.id)))}
      />
    </section>
  );
}

const SECTION_ICON = <LayoutList className="size-4 text-muted-foreground" />;
const NOTE_ICON = <StickyNote className="size-4 shrink-0 text-muted-foreground" />;

/** Which project something is in, by name; nothing for none (on its way to the Bin). */
function placeName(projects: readonly Project[], projectId: string | null): string {
  if (projectId === null) return "";
  return projectName(projects.find((p) => p.id === projectId));
}
