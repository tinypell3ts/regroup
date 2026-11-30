import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Note } from "@regroup/core";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SectionHeading } from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import { change } from "@/lib/change";
import { onCommand, runCommand } from "@/lib/commands";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = { projectId: string | null; openId: string | undefined; onOpen: (id: string) => void };

// After a keyboard move redraws the grid, focus goes back to the card moved.
let refocus: string | undefined;

// A project's notes (or the Inbox's) as cards: each its title, the start
// of its words and where its link goes. A project's notes are sorted into
// its sections, after Unsorted, where new notes land; the Inbox has none.
// Cards are dragged into another place, or moved one along with Alt and
// an arrow key.
export function NoteGrid({ projectId, openId, onOpen }: Props) {
  // A short drag with the mouse, or a press and hold on a touch screen, so clicks and scrolling still work.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );
  const cards = useStoreQuery(
    async (store) => {
      const notes = await store.notes(projectId);
      const sections = projectId ? await store.noteSections(projectId) : [];
      return { notes, sections, previews: await store.notePreviews(notes.map((n) => n.id)) };
    },
    [projectId],
  );
  // The section just added, whose name is there to type.
  const [added, setAdded] = useState<string>();
  useEffect(() => {
    if (!projectId) return;
    return onCommand("new-section", () => {
      change((store) => store.addSection(projectId, ""))
        .then(setAdded)
        .catch((e: unknown) => console.error("new section:", e));
    });
  }, [projectId]);
  if (!cards) return null;
  const { notes, sections } = cards;
  const card = (note: Note) => (
    <SortableCard key={note.id} note={note} onNudge={(by) => nudge(note, by)}>
      <NoteCard note={note} preview={cards.previews.get(note.id)} open={note.id === openId} onOpen={() => onOpen(note.id)} />
    </SortableCard>
  );
  const unsorted = notes.filter((n) => n.sectionId === null);

  // Its place among the notes beside it: those in the same section, or the unsorted ones.
  const beside = (note: Note) => notes.filter((n) => n.sectionId === note.sectionId);
  const place = (note: Note, sectionId: string | null, index: number) => void change((store) => store.placeNote(note.id, sectionId, index));

  function onDragEnd({ active, over }: DragEndEvent) {
    const note = notes.find((n) => n.id === active.id);
    const target = notes.find((n) => n.id === over?.id);
    if (!note || !target || note.id === target.id) return;
    place(note, target.sectionId, beside(target).filter((n) => n.id !== note.id).findIndex((n) => n.id === target.id) + (isAfter(notes, note, target) ? 1 : 0));
  }

  function nudge(note: Note, by: -1 | 1) {
    const there = beside(note);
    const index = there.findIndex((n) => n.id === note.id) + by;
    if (index < 0 || index >= there.length) return;
    refocus = note.id;
    place(note, note.sectionId, index);
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-8">
      <div className="flex gap-2">
        <Button data-tap variant="outline" size="sm" title="New note (N)" onClick={() => runCommand("new-note")}>
          <Plus />
          New note
        </Button>
        {projectId && (
          <Button data-tap variant="ghost" size="sm" title="New section (S)" onClick={() => runCommand("new-section")}>
            <Plus />
            Section
          </Button>
        )}
      </div>
      {notes.length === 0 && sections.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No notes yet. Keep ideas, links and research here.</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <div className="flex flex-col gap-6">
            {sections.length === 0 ? (
              <Cards notes={unsorted} card={card} />
            ) : (
              <section aria-label="Unsorted" className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 font-medium">
                  Unsorted <span className="font-normal text-muted-foreground">{unsorted.length}</span>
                </h3>
                <Cards notes={unsorted} card={card} empty="New notes land here." />
              </section>
            )}
            {sections.map((section, index) => {
              const inIt = notes.filter((n) => n.sectionId === section.id);
              return (
                <section key={section.id} aria-label={section.name || "Untitled section"} className="flex flex-col gap-2">
                  <SectionHeading section={section} index={index} of={sections.length} count={inIt.length} autoFocus={section.id === added} />
                  <Cards notes={inIt} card={card} empty="No notes in this section yet." />
                </section>
              );
            })}
          </div>
        </DndContext>
      )}
    </div>
  );
}

// One group's cards, as a grid that sorts by dragging.
function Cards({ notes, card, empty }: { notes: readonly Note[]; card: (note: Note) => ReactNode; empty?: string }) {
  if (notes.length === 0) return empty ? <p className="text-muted-foreground">{empty}</p> : null;
  return (
    <SortableContext items={notes.map((n) => n.id)} strategy={rectSortingStrategy}>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">{notes.map(card)}</ul>
    </SortableContext>
  );
}

// Dropped on a card further along, a card goes after it; further back, before it.
function isAfter(notes: readonly Note[], note: Note, target: Note): boolean {
  return notes.indexOf(target) > notes.indexOf(note);
}

function SortableCard({ note, onNudge, children }: { note: Note; onNudge: (by: -1 | 1) => void; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: note.id });
  const card = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (refocus !== note.id) return;
    refocus = undefined;
    card.current?.querySelector<HTMLElement>("[data-note-card]")?.focus();
  }, [note.sortKey, note.id]);

  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        card.current = node;
      }}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10 opacity-90" : undefined}
      {...attributes}
      {...listeners}
      // The card inside is the button.
      role={undefined}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (!e.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
        e.preventDefault();
        onNudge(e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      {children}
    </li>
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
