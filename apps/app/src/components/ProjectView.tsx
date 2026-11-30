import type { Project } from "@tiny-planner/core";
import { InlineText } from "@/components/InlineText";
import { ItemList } from "@/components/ItemList";
import { ProjectStatusSelect } from "@/components/ProjectStatus";
import { DragSpace, TopBar } from "@/components/TopBar";
import { change } from "@/lib/change";

type Props = { project: Project; openId: string | undefined; onOpen: (id: string) => void };

// One project: its title and status in the header, its items below.
export function ProjectView({ project, openId, onOpen }: Props) {
  const save = (fields: Record<string, string>) => void change((store) => store.edit("project", project.id, fields));
  return (
    <div className="flex flex-col gap-4">
      <TopBar>
        <InlineText
          key={project.id}
          aria-label="Project title"
          value={project.title}
          placeholder="Untitled project"
          onSave={(title) => save({ title })}
          className="w-full max-w-md font-medium"
        />
        <DragSpace />
        <ProjectStatusSelect status={project.status} onChange={(status) => save({ status })} />
      </TopBar>
      <div className="mx-auto w-full max-w-3xl px-4">
        <ItemList projectId={project.id} openId={openId} onOpen={onOpen} />
      </div>
    </div>
  );
}
