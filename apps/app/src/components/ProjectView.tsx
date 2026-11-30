import type { Project } from "@regroup/core";
import { ChartGantt, Ellipsis, List, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { DatePicker } from "@/components/DatePicker";
import { ProjectLinks } from "@/components/ProjectLinks";
import { ProjectTimeline } from "@/components/ProjectTimeline";
import { InlineText } from "@/components/InlineText";
import { ItemList } from "@/components/ItemList";
import { NoteGrid } from "@/components/NoteGrid";
import { ProjectStatusSelect } from "@/components/ProjectStatus";
import { TasksAndNotes, useTab } from "@/components/TasksAndNotes";
import { DragSpace, TopBar } from "@/components/TopBar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { change } from "@/lib/change";
import { onCommand } from "@/lib/commands";

type Props = {
  project: Project;
  openId: string | undefined;
  onOpen: (id: string) => void;
  openNoteId: string | undefined;
  onOpenNote: (id: string) => void;
  onOpenProject: (id: string) => void;
};

// One project: its title and status in the header, its dates under it,
// its tasks and notes below, in two tabs.
export function ProjectView({ project, openId, onOpen, openNoteId, onOpenNote, onOpenProject }: Props) {
  const [tab, setTab] = useTab(project.id, onOpenNote);
  const [mode, setMode] = useState<"list" | "timeline">(savedMode);
  const toggle = () =>
    setMode((m) => {
      const next = m === "list" ? "timeline" : "list";
      try {
        localStorage.setItem(MODE_KEY, next);
      } catch {
        // Storage can be unavailable; the choice just isn't remembered.
      }
      return next;
    });
  useEffect(() => onCommand("toggle-timeline", toggle), []);
  const save = (fields: Record<string, string | null>) => void change((store) => store.edit("project", project.id, fields));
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
        {tab === "tasks" && (
          <button
            type="button"
            data-tap
            aria-label={mode === "list" ? "Show the timeline" : "Show the list"}
            title={mode === "list" ? "Timeline (V)" : "List (V)"}
            onClick={toggle}
            className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {mode === "list" ? <ChartGantt className="size-4" /> : <List className="size-4" />}
          </button>
        )}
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
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1 text-muted-foreground">
            Start
            <DatePicker label="Project start date" placeholder="None" value={project.startDate} notAfter={project.targetDate} onChange={(start_date) => save({ start_date })} />
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            Finish by
            <DatePicker label="Project finish-by date" placeholder="None" value={project.targetDate} notBefore={project.startDate} onChange={(target_date) => save({ target_date })} />
          </span>
          <ProjectLinks project={project} onOpen={onOpenProject} />
        </div>
      </div>
      <TasksAndNotes
        tab={tab}
        onTab={setTab}
        tasks={
          mode === "list" ? (
            <div className="mx-auto w-full max-w-3xl px-4">
              <ItemList projectId={project.id} openId={openId} onOpen={onOpen} />
            </div>
          ) : (
            <ProjectTimeline projectId={project.id} openId={openId} onOpen={onOpen} />
          )
        }
        notes={<NoteGrid projectId={project.id} openId={openNoteId} onOpen={onOpenNote} />}
      />
    </div>
  );
}

const MODE_KEY = "regroup.projectMode";

// List or timeline, remembered on each device.
function savedMode(): "list" | "timeline" {
  try {
    return localStorage.getItem(MODE_KEY) === "timeline" ? "timeline" : "list";
  } catch {
    return "list";
  }
}
