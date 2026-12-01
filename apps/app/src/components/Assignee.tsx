import { assigneeChoices, assigneeLabel, assigneeOf, type Item } from "@regroup/core";
import { UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePeopleHere } from "@/lib/account";
import { onCommand } from "@/lib/commands";
import { cn } from "@/lib/utils";

// Nobody, in a picker: Select can't hold null.
const ANYONE = "anyone";

// Who's doing a task, as their photo or initials at the end of its row.
// Nothing for nobody, or in a space with only you in it.
export function AssigneeMark({ item }: { item: Pick<Item, "assigneeId"> }) {
  const { members, meId, shared } = usePeopleHere();
  const id = assigneeOf(item, members);
  if (!shared || id === null) return null;
  const label = assigneeLabel(id, members, meId);
  return (
    // Clear of the due date beside it, even where a touch screen packs the row tighter.
    <span title={label} className="ml-1 shrink-0">
      <Avatar person={members.find((m) => m.id === id)} id={id} className="size-5" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

type PickerProps = {
  value: string | null;
  onChange: (assigneeId: string | null) => void;
  /** Opens itself on Give to… (A, or from Search). */
  answersGiveTo?: boolean;
  className?: string;
};

// Who's doing a task: Anyone, You, or someone else in the space. Only in a
// shared space; elsewhere it isn't shown at all.
export function AssigneePicker({ value, onChange, answersGiveTo, className }: PickerProps) {
  const { members, meId, shared } = usePeopleHere();
  const [open, setOpen] = useState(false);
  useEffect(() => (answersGiveTo && shared ? onCommand("give-to", () => setOpen(true)) : undefined), [answersGiveTo, shared]);
  if (!shared) return null;
  const current = assigneeOf({ assigneeId: value }, members);
  return (
    <Select open={open} onOpenChange={setOpen} value={current ?? ANYONE} onValueChange={(v) => onChange(v === ANYONE ? null : v)}>
      <SelectTrigger data-tap size="sm" aria-label="Who's doing it" className={cn("border-transparent bg-transparent px-1.5 dark:bg-transparent", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={ANYONE}>
          <UserRound className="text-muted-foreground" />
          Anyone
        </SelectItem>
        {assigneeChoices(members, meId).map((member) => (
          <SelectItem key={member.id} value={member.id}>
            <Avatar person={member} id={member.id} className="size-4 text-[0.5rem]" />
            {assigneeLabel(member.id, members, meId)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
