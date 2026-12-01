import type { Project } from "@regroup/core";
import { ProjectIcon } from "@/components/ProjectStatus";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROPERTY_SELECT } from "@/lib/pill";
import { projectName } from "@/lib/project-name";

type Props = {
  /** The project it's in; null only for a moment, before a space's first project arrives. */
  value: string | null;
  projects: readonly Project[];
  onChange: (projectId: string) => void;
};

// Which area or project a task or note is in, areas first, and moving it.
export function ProjectPicker({ value, projects, onChange }: Props) {
  return (
    <Select value={value ?? ""} onValueChange={onChange}>
      <SelectTrigger data-tap size="sm" aria-label="Area or project" className={PROPERTY_SELECT}>
        <SelectValue placeholder="Pick an area or project" />
      </SelectTrigger>
      <SelectContent position="popper">
        {projects.map((project) => (
          <SelectItem key={project.id} value={project.id}>
            <ProjectIcon project={project} />
            {projectName(project)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
