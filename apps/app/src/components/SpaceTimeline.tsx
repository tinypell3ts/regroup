import { projectTaskOf, shownProjectStatus, type Project, type Task } from "@regroup/core";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import { Timeline, type TimelineRow } from "@/components/Timeline";
import { DragSpace, TopBar } from "@/components/TopBar";
import { change } from "@/lib/change";
import { useStoreQuery } from "@/lib/use-store-query";
import { projectName } from "@/lib/project-name";

// Every project in the space (not its areas, which have no finish line) on one timeline, from each one's start to its
// finish-by date, with what waits on what between them. Tapping one opens it.
export function SpaceTimeline({ onOpen }: { onOpen: (projectId: string) => void }) {
  const projects = useStoreQuery((store) => store.scheduledProjects(), []) ?? [];
  const links = useStoreQuery((store) => store.projectDependencies(), []) ?? [];
  const allTasks = useStoreQuery((store) => store.projectTasks(), []) ?? new Map<string, Task>();
  const save = (id: string, dates: { startDate: string | null; dueDate: string | null }) =>
    change((store) => store.edit("project", id, { start_date: dates.startDate, target_date: dates.dueDate }));
  return (
    <div className="flex flex-col gap-3">
      <TopBar>
        <h1 data-tauri-drag-region className="px-1.5 font-medium">
          Timeline
        </h1>
        <DragSpace />
      </TopBar>
      <Timeline
        rows={projects.map(rowOf)}
        links={links}
        allTasks={allTasks}
        words={{ one: "project", many: "projects" }}
        openId={undefined}
        onOpen={onOpen}
        onDates={(id, dates) => void save(id, dates)}
        onMoves={(moves) =>
          void change(async (store) => {
            for (const move of moves) await store.edit("project", move.id, { start_date: move.startDate, target_date: move.dueDate });
          })
        }
        resetKey="space"
      />
    </div>
  );
}

function rowOf(project: Project): TimelineRow {
  const status = shownProjectStatus(project.status);
  return {
    id: project.id,
    title: projectName(project),
    task: projectTaskOf(project),
    tone: status === "in_progress" ? "doing" : status === "completed" ? "done" : "not-started",
    icon: <ProjectStatusIcon status={project.status} />,
  };
}
