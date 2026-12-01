import type { Project } from "@regroup/core";
import { Inbox } from "lucide-react";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NO_PROJECT = "none";

type Props = {
  /** The project it's in, or null for the Inbox. */
  value: string | null;
  projects: readonly Project[];
  onChange: (projectId: string | null) => void;
  /** Offers the Inbox too (it does unless told not to). */
  inbox?: boolean;
};

// Which project a task or note is in, or the Inbox, and moving it.
export function ProjectPicker({ value, projects, onChange, inbox = true }: Props) {
  return (
    <Select value={value ?? NO_PROJECT} onValueChange={(id) => onChange(id === NO_PROJECT ? null : id)}>
      <SelectTrigger data-tap size="sm" aria-label="Project" className="border-transparent bg-transparent px-1.5 dark:bg-transparent">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {projects.map((project) => (
          <SelectItem key={project.id} value={project.id}>
            <ProjectStatusIcon status={project.status} />
            {project.title || "Untitled project"}
          </SelectItem>
        ))}
        {(inbox || value === null) && (
          <SelectItem value={NO_PROJECT}>
            <Inbox />
            Inbox
          </SelectItem>
        )}
      </SelectContent>
    </Select>
  );
}
