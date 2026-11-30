import type { Item, ItemStatus, Label } from "@tiny-planner/core";
import { ItemStatusMenu } from "@/components/ItemStatus";
import { LabelChips } from "@/components/LabelChips";
import { PriorityMenu } from "@/components/Priority";
import { cn } from "@/lib/utils";

export type ItemFields = { title?: string; status?: ItemStatus; priority?: number };

type Props = {
  item: Item;
  labels: readonly Label[];
  /** How many of its subtasks are finished, if it has any. */
  subtasks?: { done: number; total: number } | undefined;
  /** Whether it's the item open in the detail panel. */
  open?: boolean;
  onSave: (fields: ItemFields) => void;
  onOpen: () => void;
};

// One item, laid out as Linear's: priority and status (each a menu), then
// the title, which opens the item, then its subtask progress and labels.
export function ItemRow({ item, labels, subtasks, open, onSave, onOpen }: Props) {
  return (
    <div className={cn("flex h-10 items-center gap-1.5 rounded-md px-2 hover:bg-muted/40 pointer-coarse:h-12 pointer-coarse:gap-0.5", open && "bg-muted/60")}>
      <PriorityMenu priority={item.priority} onChange={(priority) => onSave({ priority })} />
      <ItemStatusMenu status={item.status} onChange={(status) => onSave({ status })} />
      <button
        type="button"
        data-item-title
        onClick={onOpen}
        className="h-full min-w-0 flex-1 truncate rounded px-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {item.title || <span className="text-muted-foreground">Untitled</span>}
      </button>
      {subtasks && (
        <span className="shrink-0 text-xs text-muted-foreground" title="Subtasks finished">
          {subtasks.done}/{subtasks.total}
        </span>
      )}
      <LabelChips labels={labels} />
    </div>
  );
}
