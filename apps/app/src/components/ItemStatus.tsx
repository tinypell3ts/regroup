import { ITEM_STATUSES, type ItemStatus } from "@tiny-planner/core";
import { Circle, CircleCheck, CircleDashed, CircleDot, CircleX, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export const itemStatuses: Record<ItemStatus, { label: string; Icon: LucideIcon; className: string }> = {
  backlog: { label: "Backlog", Icon: CircleDashed, className: "text-muted-foreground" },
  todo: { label: "Todo", Icon: Circle, className: "text-foreground" },
  in_progress: { label: "In Progress", Icon: CircleDot, className: "text-[var(--warning)]" },
  done: { label: "Done", Icon: CircleCheck, className: "text-primary" },
  cancelled: { label: "Cancelled", Icon: CircleX, className: "text-muted-foreground" },
};

export const isItemStatus = (value: string | null): value is ItemStatus =>
  value !== null && (ITEM_STATUSES as readonly string[]).includes(value);

export function ItemStatusIcon({ status, className }: { status: string | null; className?: string }) {
  const { Icon, className: colour } = itemStatuses[isItemStatus(status) ? status : "backlog"];
  return <Icon aria-hidden className={cn("size-4 shrink-0", colour, className)} />;
}

// The status icon (with its name, if asked), which opens a menu of statuses.
export function ItemStatusMenu({ status, onChange, withLabel }: { status: string | null; onChange: (status: ItemStatus) => void; withLabel?: boolean }) {
  const current = isItemStatus(status) ? itemStatuses[status].label : "No status";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-tap
        aria-label={`Status: ${current}`}
        className={cn("flex h-6 shrink-0 items-center gap-2 rounded hover:bg-muted", withLabel ? "px-1.5" : "w-6 justify-center")}
      >
        <ItemStatusIcon status={status} />
        {withLabel && current}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {ITEM_STATUSES.map((s) => (
          <DropdownMenuItem key={s} onSelect={() => onChange(s)}>
            <ItemStatusIcon status={s} />
            {itemStatuses[s].label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
