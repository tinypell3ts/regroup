import { barOf, dragged, isFinished, localToday, taskOf, type Grip, type Item } from "@regroup/core";
import type { KeyboardEvent } from "react";
import { change } from "@/lib/change";
import { formatShortDay } from "@/lib/day";
import { usePressDrag } from "@/lib/use-press-drag";
import { cn } from "@/lib/utils";

type Props = {
  item: Item;
  from: string;
  dayWidth: number;
  open: boolean;
  /** Starts before what it waits on is due, or something waiting on it does. */
  conflict?: boolean;
  onOpen: () => void;
};

// One item's bar on a project's timeline: coloured by how far along it is,
// its title inside if it fits and beside it if not; a milestone is a
// diamond. Dragging the bar moves it and dragging an end changes its start
// or due date, previewed as it goes and saved once on letting go. With
// the keyboard, ← and → move it a day, and ⇧← and ⇧→ change its due date.
export function TimelineBar({ item, from, dayWidth, open, conflict, onOpen }: Props) {
  const task = taskOf(item);
  const save = (grip: Grip, days: number) => {
    if (days === 0) return;
    const dates = dragged(task, grip, days);
    void change((store) => store.edit("item", item.id, { start_date: dates.startDate, due_date: dates.dueDate }));
  };
  const daysOf = (dx: number) => Math.round(dx / dayWidth);
  const { drag, begin, handlers: pointer } = usePressDrag<Grip>({ onDrop: (d) => save(d.data, daysOf(d.dx)), onTap: onOpen });
  const dragging = drag?.started === true;
  const preview = dragging && daysOf(drag.dx) !== 0 ? { ...task, ...dragged(task, drag.data, daysOf(drag.dx)) } : task;
  const bar = barOf(preview, from, dayWidth);
  const label = item.title || "Untitled";
  if (!bar) return null;

  const keys = (e: KeyboardEvent<HTMLElement>) => {
    const days = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (days === 0 || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    save(e.shiftKey && !item.isMilestone ? "end" : "move", days);
  };
  const handlers = { ...pointer, onKeyDown: keys };
  const down = begin;
  const dates = dragging ? spanText(preview) : undefined;

  if (bar.milestone) {
    return (
      <button
        type="button"
        aria-label={`${label}, milestone`}
        onPointerDown={down("move")}
        {...handlers}
        className="absolute top-1/2 flex -translate-y-1/2 touch-none items-center gap-2 whitespace-nowrap select-none"
        style={{ left: bar.x + bar.width / 2 - 7 }}
      >
        <span
          className={cn(
            "size-3.5 rotate-45 rounded-[2px]",
            conflict ? "bg-destructive" : "bg-primary",
            (open || dragging) && "ring-2 ring-ring",
            isFinished(item.status) && "opacity-50",
          )}
        />
        <span className="text-xs">{dates ?? label}</span>
      </button>
    );
  }
  const roomy = bar.width >= 96;
  return (
    <div className={cn("absolute top-1/2 h-6 -translate-y-1/2 touch-none select-none", dragging && "z-20")} style={{ left: bar.x, width: bar.width }}>
      <button
        type="button"
        aria-label={label}
        onPointerDown={down("move")}
        {...handlers}
        className={cn(
          "flex size-full items-center rounded-md px-2 text-xs whitespace-nowrap",
          barColour(item.status),
          conflict && "ring-2 ring-destructive",
          (open || dragging) && "ring-2 ring-ring",
        )}
      >
        {roomy && !dates ? <span className="truncate">{label}</span> : null}
      </button>
      {(!roomy || dates) && <span className="pointer-events-none absolute top-1/2 left-full ml-2 -translate-y-1/2 text-xs whitespace-nowrap">{dates ?? label}</span>}
      {/* The ends, to change the start or the due date: wider for a finger. */}
      {(["start", "end"] as const).map((grip) => (
        <span
          key={grip}
          aria-hidden
          onPointerDown={down(grip)}
          {...handlers}
          className={cn("absolute inset-y-0 w-2 cursor-ew-resize pointer-coarse:w-4", grip === "start" ? "left-0" : "right-0")}
        />
      ))}
    </div>
  );
}

function barColour(status: string | null): string {
  if (status === "in_progress") return "bg-primary/80 text-primary-foreground";
  if (isFinished(status)) return "bg-muted text-muted-foreground line-through";
  return "bg-muted-foreground/40 text-foreground";
}

// "23 Nov – 3 Dec", while dragging.
function spanText(task: { startDate: string | null; dueDate: string | null; isMilestone: boolean }): string {
  const today = localToday();
  const start = task.isMilestone ? null : task.startDate;
  const due = task.dueDate;
  if (start && due && start !== due) return `${formatShortDay(start, today)} – ${formatShortDay(due, today)}`;
  return formatShortDay(due ?? start ?? today, today);
}

