import type { Project } from "@tiny-planner/core";
import { InlineText } from "@/components/InlineText";
import { ItemList } from "@/components/ItemList";
import { ProjectStatusSelect } from "@/components/ProjectStatus";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { change } from "@/lib/change";

// One project: its title and status in the header, its items below.
export function ProjectView({ project }: { project: Project }) {
  const save = (fields: Record<string, string>) => void change((store) => store.edit("project", project.id, fields));
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2 border-b px-4 py-2">
        <SidebarTrigger />
        <InlineText
          key={project.id}
          aria-label="Project title"
          value={project.title}
          placeholder="Untitled project"
          onSave={(title) => save({ title })}
          className="flex-1 text-base font-medium"
        />
        <ProjectStatusSelect status={project.status} onChange={(status) => save({ status })} />
      </header>
      <div className="mx-auto w-full max-w-3xl px-4">
        <ItemList projectId={project.id} />
      </div>
    </div>
  );
}
