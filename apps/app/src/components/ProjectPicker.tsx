import type { Project } from "@regroup/core";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { projectName } from "@/lib/project-name";

type Props = {
  /** The project it's in; null only for a moment, before a space's first project arrives. */
  value: string | null;
  projects: readonly Project[];
  onChange: (projectId: string) => void;
};

// Which project a task or note is in, and moving it.
export function ProjectPicker({ value, projects, onChange }: Props) {
  return (
    <Select value={value ?? ""} onValueChange={onChange}>
      <SelectTrigger data-tap size="sm" aria-label="Project" className="border-transparent bg-transparent px-1.5 dark:bg-transparent">
        <SelectValue placeholder="Pick a project" />
      </SelectTrigger>
      <SelectContent position="popper">
        {projects.map((project) => (
          <SelectItem key={project.id} value={project.id}>
            <ProjectStatusIcon status={project.status} />
            {projectName(project)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
