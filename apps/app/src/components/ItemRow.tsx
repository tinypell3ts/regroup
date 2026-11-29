import { ITEM_STATUSES, type Item, type ItemStatus } from "@tiny-planner/core";
import { useEffect, useRef, useState } from "react";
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

// One item: its title is edited in place (saved on Enter or leaving the
// field, Escape undoes), and its status picked from a menu.
export function ItemRow({ item, onSave }: Props) {
  const [draft, setDraft] = useState(item.title ?? "");
  const [editing, setEditing] = useState(false);
  const discard = useRef(false);

  // Another device's edit shows up, unless you're typing over it.
  useEffect(() => {
    if (!editing) setDraft(item.title ?? "");
  }, [item.title, editing]);

  function finish() {
    setEditing(false);
    const title = draft.trim();
    if (discard.current || !title || title === item.title) {
      discard.current = false;
      setDraft(item.title ?? "");
      return;
    }
    onSave({ title });
  }

  return (
    <li className="flex items-center gap-2 px-1.5 py-1">
      <input
        aria-label="Title"
        value={draft}
        onFocus={() => setEditing(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === "Escape") discard.current = true;
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }}
        className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 outline-none focus:bg-muted"
      />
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
