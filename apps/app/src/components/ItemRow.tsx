import type { Item, ItemStatus, Label } from "@tiny-planner/core";
import { InlineText } from "@/components/InlineText";
import { ItemStatusMenu } from "@/components/ItemStatus";
import { LabelChips } from "@/components/LabelChips";
import { PriorityMenu } from "@/components/Priority";

export type ItemFields = { title?: string; status?: ItemStatus; priority?: number };

type Props = {
  item: Item;
  labels: readonly Label[];
  onSave: (fields: ItemFields) => void;
};

// One item, laid out as Linear's: priority, status, title edited in place, labels.
export function ItemRow({ item, labels, onSave }: Props) {
  return (
    <div className="flex h-10 items-center gap-1.5 px-2 hover:bg-muted/40">
      <PriorityMenu priority={item.priority} onChange={(priority) => onSave({ priority })} />
      <ItemStatusMenu status={item.status} onChange={(status) => onSave({ status })} />
      <InlineText aria-label="Title" value={item.title} onSave={(title) => onSave({ title })} className="flex-1" />
      <LabelChips labels={labels} />
    </div>
  );
}
