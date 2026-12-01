import { isBlocked, projectTaskOf, type Project } from "@regroup/core";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WaitingOn } from "@/components/WaitingOn";
import { useBackButton } from "@/lib/back";
import { PILL } from "@/lib/pill";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";
import { projectName } from "@/lib/project-name";

type Props = { project: Project; onOpen: (projectId: string) => void };

// What a project is waiting on, and what it's holding up, among the
// space's projects: a button beside its dates, so the list stays in view.
export function ProjectLinks({ project, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  useBackButton(open, () => setOpen(false));
  const links = useStoreQuery((store) => store.projectDependencies(), []) ?? [];
  const tasks = useStoreQuery((store) => store.projectTasks(), []);
  const projects = useStoreQuery((store) => store.scheduledProjects(), []) ?? [];
  const waiting = tasks !== undefined && isBlocked(project.id, tasks, links);
  const count = links.filter((d) => d.blockedId === project.id || d.blockerId === project.id).length;
  const things = projects.map((p) => ({
    id: p.id,
    title: projectName(p),
    icon: <ProjectStatusIcon status={p.status} />,
    finished: projectTaskOf(p).finished,
  }));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger data-tap className={cn(PILL, "text-muted-foreground hover:text-foreground")}>
        <Link2 className="size-4" />
        {count === 0 ? "Waiting on…" : `Waiting on and holding up (${count})`}
        {waiting && <span className="rounded bg-destructive/15 px-1.5 text-xs text-destructive">Waiting</span>}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <WaitingOn
          id={project.id}
          kind="project"
          things={things}
          links={links}
          tasks={tasks}
          words={{ one: "project", many: "projects" }}
          onOpen={(id) => {
            setOpen(false);
            onOpen(id);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

