import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Note } from "@regroup/core";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NewMark } from "@/components/NewMark";
import { SectionHeading } from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import { change } from "@/lib/change";
import { onCommand, runCommand } from "@/lib/commands";
import { useFileUrl } from "@/lib/files";
import { hostOf, noteName } from "@/lib/note-names";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = { projectId: string | null; openId: string | undefined; onOpen: (id: string) => void };

// After a keyboard move redraws the grid, focus goes back to the card moved.
let refocus: string | undefined;

// Each section, and Unsorted, takes cards dropped on it outside its cards.
const SECTION_ID = "section:";
const UNSORTED = "unsorted";

// The card under the pointer or finger, else the section it's in, else the nearest card.
const collisions: CollisionDetection = (args) => {
  const under = pointerWithin(args);
  const cards = under.filter((c) => !String(c.id).startsWith(SECTION_ID));
  if (cards.length > 0) return cards;
  return under.length > 0 ? under : closestCenter(args);
};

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
      const ids = notes.map((n) => n.id);
      return { notes, sections, previews: await store.notePreviews(ids), photos: await store.notePictures(ids), fresh: await store.unseen("note", ids) };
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
      <NoteCard note={note} preview={cards.previews.get(note.id)} photo={cards.photos.get(note.id)} fresh={cards.fresh.has(note.id)} open={note.id === openId} onOpen={() => onOpen(note.id)} />
    </SortableCard>
  );
  const unsorted = notes.filter((n) => n.sectionId === null);

  // Its place among the notes beside it: those in the same section, or the unsorted ones.
  const beside = (note: Note) => notes.filter((n) => n.sectionId === note.sectionId);
  const place = (note: Note, sectionId: string | null, index: number) => void change((store) => store.placeNote(note.id, sectionId, index));

  function onDragEnd({ active, over }: DragEndEvent) {
    const note = notes.find((n) => n.id === active.id);
    if (!note || !over || note.id === over.id) return;
    const overId = String(over.id);
    if (overId.startsWith(SECTION_ID)) {
      // Dropped in a section, not on a card: at its end.
      const id = overId.slice(SECTION_ID.length);
      const sectionId = id === UNSORTED ? null : id;
      place(note, sectionId, notes.filter((n) => n.sectionId === sectionId && n.id !== note.id).length);
      return;
    }
    const target = notes.find((n) => n.id === overId);
    if (!target) return;
    const index = beside(target).filter((n) => n.id !== note.id).findIndex((n) => n.id === target.id);
    // From another section a card goes before the one it's dropped on; within one, where it was dragged to.
    place(note, target.sectionId, index + (note.sectionId === target.sectionId && isAfter(notes, note, target) ? 1 : 0));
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
        <DndContext sensors={sensors} collisionDetection={collisions} onDragEnd={onDragEnd}>
          <div className="flex flex-col gap-6">
            {sections.length === 0 ? (
              <Cards notes={unsorted} card={card} />
            ) : (
              <DropSection id={null} label="Unsorted">
                <h3 className="flex items-center gap-2 font-medium">
                  Unsorted <span className="font-normal text-muted-foreground">{unsorted.length}</span>
                </h3>
                <Cards notes={unsorted} card={card} empty="New notes land here." />
              </DropSection>
            )}
            {sections.map((section, index) => {
              const inIt = notes.filter((n) => n.sectionId === section.id);
              return (
                <DropSection key={section.id} id={section.id} label={section.name || "Untitled section"}>
                  <SectionHeading section={section} index={index} of={sections.length} count={inIt.length} autoFocus={section.id === added} />
                  <Cards notes={inIt} card={card} empty="Drag notes here." />
                </DropSection>
              );
            })}
          </div>
        </DndContext>
      )}
    </div>
  );
}

// A section, or Unsorted (null), that takes cards dropped on it.
function DropSection({ id, label, children }: { id: string | null; label: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${SECTION_ID}${id ?? UNSORTED}` });
  return (
    <section ref={setNodeRef} aria-label={label} data-section={id ?? ""} className={cn("-m-2 flex scroll-mt-14 flex-col gap-2 rounded-lg p-2", isOver && "bg-muted/30")}>
      {children}
    </section>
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

type CardProps = {
  note: Note;
  preview: string | undefined;
  /** Its first photo's preview, by hash, if it has one. */
  photo: string | undefined;
  /** Whether it has comments new to you. */
  fresh: boolean;
  open: boolean;
  onOpen: () => void;
};

function NoteCard({ note, preview, photo, fresh, open, onOpen }: CardProps) {
  // A link that hasn't said its title yet (or won't) goes by its address.
  const title = noteName(note);
  const [pictureFailed, setPictureFailed] = useState(false);
  // A link's own picture first; else the note's first photo.
  const photoUrl = useFileUrl(note.linkImage && !pictureFailed ? undefined : photo);
  return (
    <button
      type="button"
      data-note-card={note.id}
      onClick={onOpen}
      className={cn(
        "flex h-40 w-full flex-col gap-1.5 overflow-hidden rounded-lg border bg-card p-3 text-left hover:border-ring/60 focus-visible:border-ring focus-visible:outline-none",
        open && "border-ring",
      )}
    >
      {note.linkImage && !pictureFailed && (
        // Straight from the site, telling it nothing of where it's shown.
        <img
          src={note.linkImage}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setPictureFailed(true)}
          className={CARD_PICTURE}
        />
      )}
      {photoUrl && <img src={photoUrl} alt="" className={CARD_PICTURE} />}
      {/* A long link has no spaces to wrap at, so it may break anywhere. */}
      <span className="flex shrink-0 items-start gap-1.5">
        <span className={cn("line-clamp-2 min-w-0 flex-1 font-medium [overflow-wrap:anywhere]", !title && "text-muted-foreground")}>{title || "Untitled"}</span>
        {fresh && <span className="mt-1.5"><NewMark /></span>}
      </span>
      {preview && <span className="line-clamp-5 min-h-0 whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]">{preview}</span>}
      {note.linkUrl && <span className="mt-auto shrink-0 truncate text-xs text-muted-foreground">{hostOf(note.linkUrl)}</span>}
    </button>
  );
}

const CARD_PICTURE = "-mx-3 -mt-3 mb-1 h-20 w-[calc(100%+1.5rem)] max-w-none shrink-0 object-cover";
