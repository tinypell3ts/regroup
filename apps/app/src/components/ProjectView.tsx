import type { Project } from "@regroup/core";
import { ArrowRight, ArrowRightLeft, ChartGantt, Ellipsis, List, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { DatePicker } from "@/components/DatePicker";
import { ProjectLinks } from "@/components/ProjectLinks";
import { ProjectPhoto } from "@/components/ProjectPhoto";
import { SharedDoc } from "@/components/SharedDoc";
import { ProjectTimeline } from "@/components/ProjectTimeline";
import { InlineText } from "@/components/InlineText";
import { ItemList } from "@/components/ItemList";
import { NoteGrid } from "@/components/NoteGrid";
import { ProjectStatusSelect } from "@/components/ProjectStatus";
import { TasksAndNotes, useTab } from "@/components/TasksAndNotes";
import { DragSpace, TopBar } from "@/components/TopBar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { change } from "@/lib/change";
import { NEEDS_A_PROJECT } from "@/lib/places";
import { useStoreQuery } from "@/lib/use-store-query";
import { onCommand } from "@/lib/commands";
import { useDoc } from "@/lib/doc";
import { turnInto } from "@/lib/project-kind";
import { turnIntoLabel } from "@/lib/project-name";
import { PILL } from "@/lib/pill";
import { cn } from "@/lib/utils";
import { projectName } from "@/lib/project-name";

type Props = {
  project: Project;
  openId: string | undefined;
  onOpen: (id: string) => void;
  openNoteId: string | undefined;
  onOpenNote: (id: string) => void;
  onOpenProject: (id: string) => void;
};

// One area or project, laid out like Linear's: its photo, a large title
// and its description, a project's properties as pills (status, dates,
// what it waits on), then its tasks and notes. An area has no finish
// line, so no pills and no timeline: just its list.
export function ProjectView({ project, openId, onOpen, openNoteId, onOpenNote, onOpenProject }: Props) {
  const last = (useStoreQuery(async (store) => (await store.projects()).length, []) ?? 2) === 1;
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
  const isArea = project.kind === "area";
  useEffect(() => (isArea ? undefined : onCommand("toggle-timeline", toggle)), [isArea]);
  useEffect(() => onCommand("turn-into", () => void turnInto(project)), [project]);
  const save = (fields: Record<string, string | null>) => void change((store) => store.edit("project", project.id, fields));
  return (
    <div className="flex flex-col gap-4">
      <TopBar>
        <span className="min-w-0 truncate font-medium">{projectName(project)}</span>
        <DragSpace />
        {tab === "tasks" && !isArea && (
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
            aria-label={isArea ? "Area actions" : "Project actions"}
            className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Ellipsis className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void turnInto(project)}>
              <ArrowRightLeft />
              {turnIntoLabel(project)}
            </DropdownMenuItem>
            {/* Into the Bin, with its tasks and notes, until restored; never the space's last. */}
            <DropdownMenuItem variant="destructive" disabled={last} onSelect={() => void change((store) => store.remove("project", project.id))}>
              <Trash2 />
              {isArea ? "Delete area" : "Delete project"}
            </DropdownMenuItem>
            {last && <p className="px-2 pb-1.5 text-xs text-muted-foreground">{NEEDS_A_PROJECT}</p>}
          </DropdownMenuContent>
        </DropdownMenu>
      </TopBar>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pt-4">
        <ProjectPhoto project={project} />
        <InlineText
          key={project.id}
          aria-label={isArea ? "Area title" : "Project title"}
          value={project.title}
          placeholder={isArea ? "Untitled area" : "Untitled project"}
          onSave={(title) => save({ title })}
          className="-mx-1.5 w-[calc(100%+0.75rem)] text-2xl font-semibold pointer-coarse:min-h-12"
        />
        <Description projectId={project.id} />
        {!isArea && (
          <div className="flex flex-wrap items-center gap-2">
            <ProjectStatusSelect status={project.status} onChange={(status) => save({ status })} className={cn(PILL, "border-border data-[size=sm]:h-8 data-[size=sm]:rounded-full pointer-coarse:data-[size=sm]:h-12")} />
            <div className="flex h-8 items-center gap-0.5 rounded-full border bg-background/60 px-1.5 text-sm pointer-coarse:h-12">
              <DatePicker label="Project start date" placeholder="Start" value={project.startDate} notAfter={project.targetDate} onChange={(start_date) => save({ start_date })} className="rounded-full" />
              <ArrowRight className="size-3.5 text-muted-foreground" />
              <DatePicker label="Project finish-by date" placeholder="Finish by" value={project.targetDate} notBefore={project.startDate} onChange={(target_date) => save({ target_date })} className="rounded-full" />
            </div>
            <ProjectLinks project={project} onOpen={onOpenProject} />
          </div>
        )}
      </div>
      <TasksAndNotes
        tab={tab}
        onTab={setTab}
        tasks={
          mode === "list" || isArea ? (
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

// What the project is for, in words of its own, shared like a note's.
function Description({ projectId }: { projectId: string }) {
  const doc = useDoc(projectId);
  return <div className="min-h-12">{doc && <SharedDoc key={projectId} doc={doc} label="Description" placeholder="Add a description…" />}</div>;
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
