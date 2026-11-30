import { Minus, OctagonAlert, SignalHigh, SignalLow, SignalMedium, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// As stored (PRIORITIES in core): 0 is no priority, then 1 (urgent) to 4 (low).
const priorities: readonly { value: number; label: string; Icon: LucideIcon; className: string }[] = [
  { value: 0, label: "No priority", Icon: Minus, className: "text-muted-foreground" },
  { value: 1, label: "Urgent", Icon: OctagonAlert, className: "text-[var(--danger)]" },
  { value: 2, label: "High", Icon: SignalHigh, className: "text-foreground" },
  { value: 3, label: "Medium", Icon: SignalMedium, className: "text-foreground" },
  { value: 4, label: "Low", Icon: SignalLow, className: "text-foreground" },
];

const priorityOf = (value: number | null) => priorities.find((p) => p.value === value) ?? priorities[0];

export function PriorityIcon({ priority, className }: { priority: number | null; className?: string }) {
  const p = priorityOf(priority);
  if (!p) return null;
  return <p.Icon aria-hidden className={cn("size-4 shrink-0", p.className, className)} />;
}

// The priority icon, which opens a menu of priorities.
export function PriorityMenu({ priority, onChange }: { priority: number | null; onChange: (priority: number) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Priority: ${priorityOf(priority)?.label}`} className="grid size-6 shrink-0 place-items-center rounded hover:bg-muted">
        <PriorityIcon priority={priority} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {priorities.map((p) => (
          <DropdownMenuItem key={p.value} onSelect={() => onChange(p.value)}>
            <PriorityIcon priority={p.value} />
            {p.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
