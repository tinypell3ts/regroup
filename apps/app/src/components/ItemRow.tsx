import { ITEM_STATUSES, type Item, type ItemStatus } from "@tiny-planner/core";
import { InlineText } from "@/components/InlineText";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const statusLabel: Record<ItemStatus, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  done: "Done",
  cancelled: "Cancelled",
};

const isStatus = (value: string): value is ItemStatus => (ITEM_STATUSES as readonly string[]).includes(value);

type Props = {
  item: Item;
  onSave: (fields: { title?: string; status?: ItemStatus }) => void;
};

// One item: its title is edited in place, and its status picked from a menu.
export function ItemRow({ item, onSave }: Props) {
  return (
    <li className="flex items-center gap-2 px-1.5 py-1">
      <InlineText aria-label="Title" value={item.title} onSave={(title) => onSave({ title })} className="flex-1" />
      <Select value={item.status ?? undefined} onValueChange={(value) => isStatus(value) && onSave({ status: value })}>
        <SelectTrigger size="sm" aria-label="Status" className="w-32 border-transparent">
          <SelectValue placeholder="No status" />
        </SelectTrigger>
        <SelectContent position="popper">
          {ITEM_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              {statusLabel[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </li>
  );
}
