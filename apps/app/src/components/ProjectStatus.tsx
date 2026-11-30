import { PROJECT_STATUSES, type ProjectStatus } from "@tiny-planner/core";
import { CircleCheck, CircleDashed, CircleDot, CirclePause, CircleX, type LucideIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const projectStatuses: Record<ProjectStatus, { label: string; Icon: LucideIcon; className: string }> = {
  planned: { label: "Planned", Icon: CircleDashed, className: "text-muted-foreground" },
  in_progress: { label: "In Progress", Icon: CircleDot, className: "text-[var(--warning)]" },
  paused: { label: "Paused", Icon: CirclePause, className: "text-muted-foreground" },
  completed: { label: "Completed", Icon: CircleCheck, className: "text-primary" },
  cancelled: { label: "Cancelled", Icon: CircleX, className: "text-muted-foreground" },
};

export const isProjectStatus = (value: string | null): value is ProjectStatus =>
  value !== null && (PROJECT_STATUSES as readonly string[]).includes(value);

export function ProjectStatusIcon({ status, className }: { status: string | null; className?: string }) {
  const { Icon, className: colour } = projectStatuses[isProjectStatus(status) ? status : "planned"];
  return <Icon aria-hidden className={cn("size-4 shrink-0", colour, className)} />;
}

export function ProjectStatusSelect({ status, onChange }: { status: string | null; onChange: (status: ProjectStatus) => void }) {
  return (
    <Select value={isProjectStatus(status) ? status : "planned"} onValueChange={(v) => isProjectStatus(v) && onChange(v)}>
      <SelectTrigger data-tap size="sm" aria-label="Project status" className="shrink-0 border-transparent">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {PROJECT_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            <ProjectStatusIcon status={s} />
            {projectStatuses[s].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
