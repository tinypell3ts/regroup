import { isFinished, isOverdue, localToday, type Item, type ItemStatus, type Label } from "@regroup/core";
import { Diamond, OctagonAlert, Sun } from "lucide-react";
import { ItemStatusMenu } from "@/components/ItemStatus";
import { LabelChips } from "@/components/LabelChips";
import { PriorityMenu } from "@/components/Priority";
import { formatDay, formatRowDay } from "@/lib/day";
import { NewMark } from "@/components/NewMark";
import { cn } from "@/lib/utils";
import { AssigneeMark } from "@/components/Assignee";

export type ItemFields = {
  title?: string;
  status?: ItemStatus;
  priority?: number;
  start_date?: string | null;
  due_date?: string | null;
  is_milestone?: boolean;
  assignee_id?: string | null;
};

type Props = {
  item: Item;
  labels: readonly Label[];
  /** How many of its subtasks are finished, if it has any. */
  subtasks?: { done: number; total: number } | undefined;
  /** Waiting on something unfinished, or caught in a loop of dependencies. */
  blocked?: "blocked" | "loop" | undefined;
  /** Whether it's the item open. */
  open?: boolean;
  /** Whether it has comments new to you. */
  fresh?: boolean;
  /** Whether you've picked it for today. */
  today?: boolean;
  onSave: (fields: ItemFields) => void;
  onOpen: () => void;
};

// One item, after Linear's: its status (a menu), then the title, which
// opens the item, then whether it has new comments, whether you've picked
// it for today, whether it's blocked, its subtask progress, its priority
// if it has one (a menu), labels, due date and who's doing it.
export function ItemRow({ item, labels, subtasks, blocked, open, fresh, today, onSave, onOpen }: Props) {
  return (
    <div className={cn("flex h-10 items-center gap-1.5 rounded-md px-2 hover:bg-muted/40 pointer-coarse:h-12 pointer-coarse:gap-0.5", open && "bg-muted/60")}>
      <ItemStatusMenu status={item.status} onChange={(status) => onSave({ status })} />
      <button
        type="button"
        data-item-title={item.id}
        onClick={onOpen}
        className="h-full min-w-0 flex-1 truncate rounded px-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {item.title || <span className="text-muted-foreground">Untitled</span>}
      </button>
      {fresh && <NewMark />}
      {today && <Sun aria-label="Picked for today" className="size-3.5 shrink-0 text-[var(--warning)]" />}
      {blocked && (
        <span className="shrink-0 text-destructive" title={blocked === "loop" ? "Waiting on itself, through other tasks" : "Waiting for something to be finished"}>
          <OctagonAlert className="size-3.5" aria-label={blocked === "loop" ? "Waiting on itself" : "Waiting"} />
        </span>
      )}
      {subtasks && (
        <span className="shrink-0 text-xs text-muted-foreground" title="Steps done">
          {subtasks.done}/{subtasks.total}
        </span>
      )}
      {/* Only once set, so a row without one starts with its status and title. */}
      {Boolean(item.priority) && <PriorityMenu priority={item.priority} onChange={(priority) => onSave({ priority })} />}
      <LabelChips labels={labels} />
      <DueDate item={item} />
      <AssigneeMark item={item} />
    </div>
  );
}

// The due date, as every row writes it ("Tomorrow", "Fri", "15 Mar"), red
// once it's past and the item isn't finished; a milestone shows a diamond.
function DueDate({ item }: { item: Item }) {
  if (!item.dueDate) return null;
  const today = localToday();
  const late = isOverdue(item.dueDate, isFinished(item.status), today);
  return (
    <span
      className={cn("flex shrink-0 items-center gap-1 text-xs", late ? "text-destructive" : "text-muted-foreground")}
      title={`${item.isMilestone ? "Key date" : "Due"} ${formatDay(item.dueDate, today)}${late ? ", late" : ""}`}
    >
      {item.isMilestone && <Diamond className="size-3 fill-current" />}
      {formatRowDay(item.dueDate, today)}
    </span>
  );
}
