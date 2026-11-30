import type { Project } from "@tiny-planner/core";
import { Ellipsis, Trash2 } from "lucide-react";
import { InlineText } from "@/components/InlineText";
import { ItemList } from "@/components/ItemList";
import { ProjectStatusSelect } from "@/components/ProjectStatus";
import { DragSpace, TopBar } from "@/components/TopBar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
          className="w-full max-w-md font-medium pointer-coarse:min-h-12"
        />
        <DragSpace />
        <ProjectStatusSelect status={project.status} onChange={(status) => save({ status })} />
        <DropdownMenu>
          <DropdownMenuTrigger
            data-tap
            aria-label="Project actions"
            className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Ellipsis className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {/* Into the Trash, with its items, until restored. */}
            <DropdownMenuItem variant="destructive" onSelect={() => void change((store) => store.remove("project", project.id))}>
              <Trash2 />
              Delete project
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TopBar>
      <div className="mx-auto w-full max-w-3xl px-4">
        <ItemList projectId={project.id} openId={openId} onOpen={onOpen} />
      </div>
    </div>
  );
}
