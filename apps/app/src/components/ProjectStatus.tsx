import { PROJECT_STATUSES, shownProjectStatus, type Project, type ProjectStatus } from "@regroup/core";
import { CircleCheck, CircleDashed, CircleDot, CirclePause, Layers, type LucideIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const projectStatuses: Record<ProjectStatus, { label: string; Icon: LucideIcon; className: string }> = {
  planned: { label: "Planned", Icon: CircleDashed, className: "text-muted-foreground" },
  in_progress: { label: "Underway", Icon: CircleDot, className: "text-[var(--warning)]" },
  paused: { label: "Paused", Icon: CirclePause, className: "text-muted-foreground" },
  completed: { label: "Done", Icon: CircleCheck, className: "text-primary" },
};

export const isProjectStatus = (value: string | null): value is ProjectStatus =>
  value !== null && (PROJECT_STATUSES as readonly string[]).includes(value);

export function ProjectStatusIcon({ status, className }: { status: string | null; className?: string }) {
  const { Icon, className: colour } = projectStatuses[shownProjectStatus(status) ?? "planned"];
  return <Icon aria-hidden className={cn("size-4 shrink-0", colour, className)} />;
}

/** An area's mark, which has no status, or a project's status. */
export function ProjectIcon({ project, className }: { project: Pick<Project, "kind" | "status">; className?: string }) {
  if (project.kind === "area") return <Layers aria-hidden className={cn("size-4 shrink-0 text-muted-foreground", className)} />;
  return <ProjectStatusIcon status={project.status} className={className} />;
}

export function ProjectStatusSelect({ status, onChange, className }: { status: string | null; onChange: (status: ProjectStatus) => void; className?: string }) {
  return (
    <Select value={shownProjectStatus(status) ?? "planned"} onValueChange={(v) => isProjectStatus(v) && onChange(v)}>
      <SelectTrigger data-tap size="sm" aria-label="Project status" className={cn("shrink-0 border-transparent", className)}>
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
