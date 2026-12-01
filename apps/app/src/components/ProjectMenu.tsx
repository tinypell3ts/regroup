import { PROJECT_STATUSES, type Project } from "@regroup/core";
import { ArrowRightLeft, CircleDot, Trash2 } from "lucide-react";
import { ProjectStatusIcon, projectStatuses } from "@/components/ProjectStatus";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { change } from "@/lib/change";
import { NEEDS_A_PROJECT } from "@/lib/places";
import { isTouchOnly } from "@/lib/pointer";
import { turnInto } from "@/lib/project-kind";
import { turnIntoLabel } from "@/lib/project-name";

// Right-click on an area or project in the sidebar: change a project's
// status, turn one into the other, or delete it (into the Bin, with its
// tasks and notes), unless it's the space's last. Not on touch screens.
export function ProjectMenu({ project, last, children }: { project: Project; last: boolean; children: React.ReactNode }) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={isTouchOnly}>
        <div>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        {project.kind === "project" && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <CircleDot />
              Status
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <ContextMenuRadioGroup
                value={project.status ?? "planned"}
                onValueChange={(status) => void change((store) => store.edit("project", project.id, { status }))}
              >
                {PROJECT_STATUSES.map((s) => (
                  <ContextMenuRadioItem key={s} value={s}>
                    <ProjectStatusIcon status={s} />
                    {projectStatuses[s].label}
                  </ContextMenuRadioItem>
                ))}
              </ContextMenuRadioGroup>
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
        <ContextMenuItem onSelect={() => void turnInto(project)}>
          <ArrowRightLeft />
          {turnIntoLabel(project)}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" disabled={last} onSelect={() => void change((store) => store.remove("project", project.id))}>
          <Trash2 />
          {project.kind === "area" ? "Delete area" : "Delete project"}
        </ContextMenuItem>
        {last && <p className="px-2 pb-1.5 text-xs text-muted-foreground">{NEEDS_A_PROJECT}</p>}
      </ContextMenuContent>
    </ContextMenu>
  );
}
