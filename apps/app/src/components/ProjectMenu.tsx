import { PROJECT_STATUSES, type Project } from "@tiny-planner/core";
import { CircleDot, Trash2 } from "lucide-react";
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
import { isTouchOnly } from "@/lib/pointer";

// Right-click on a project in the sidebar: change its status, or delete
// it (into the Trash, with its items). Not on touch screens.
export function ProjectMenu({ project, children }: { project: Project; children: React.ReactNode }) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={isTouchOnly}>
        <div>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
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
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => void change((store) => store.remove("project", project.id))}>
          <Trash2 />
          Delete project
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
