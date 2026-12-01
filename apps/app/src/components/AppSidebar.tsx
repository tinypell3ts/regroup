import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { moveTo, placeAt, type FieldValue, type Project, type ProjectKind } from "@regroup/core";
import { ChartGantt, Plus, Search, Sun, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AccountMenu, type Account } from "@/components/AccountMenu";
import { ProjectMenu } from "@/components/ProjectMenu";
import { ProjectIcon } from "@/components/ProjectStatus";
import { SyncStatus } from "@/components/SyncStatus";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { applyPlacement, change } from "@/lib/change";
import { onCommand, runCommand } from "@/lib/commands";
import { useStoreQuery } from "@/lib/use-store-query";
import { projectName } from "@/lib/project-name";
import { sameView, type View } from "@/lib/view";

type Props = {
  projects: readonly Project[];
  /** What the main area shows. */
  view: View;
  onSelect: (view: View) => void;
  account: Account;
};

// After a keyboard move re-renders the list, focus goes back to the project moved.
let refocus: string | undefined;

export function AppSidebar({ projects, view, onSelect, account }: Props) {
  const { setOpenMobile, isMobile } = useSidebar();

  // + opens a field for the new area's or project's name; Enter creates it.
  const [naming, setNaming] = useState<ProjectKind>();
  // New area and New project in the command menu: the same field, with the sidebar open on a phone so it shows.
  useEffect(() => {
    const name = (kind: ProjectKind) => () => {
      if (isMobile) setOpenMobile(true);
      setNaming(kind);
    };
    const offs = [onCommand("new-area", name("area")), onCommand("new-project", name("project"))];
    return () => offs.forEach((off) => off());
  }, [isMobile, setOpenMobile]);

  const trashed = useStoreQuery(async (store) => (await store.trash()).length, []) ?? 0;

  const select = (next: View) => {
    onSelect(next);
    setOpenMobile(false);
  };

  // Areas and projects each keep their own order, among their own kind.
  const areas = projects.filter((p) => p.kind === "area");
  const onlyProjects = projects.filter((p) => p.kind === "project");

  async function move(group: readonly Project[], id: string, toIndex: number) {
    if (toIndex < 0 || toIndex >= group.length) return;
    await change((store) => applyPlacement(store, "project", id, moveTo(group, id, toIndex)));
  }

  async function create(kind: ProjectKind, title: string) {
    setNaming(undefined);
    const group = kind === "area" ? areas : onlyProjects;
    const id = await change(async (store) => {
      const placement = placeAt(group, group.length);
      // An area has no status; a project starts Planned.
      const shape: Record<string, FieldValue> = kind === "area" ? { kind } : { kind, status: "planned" };
      const created = await store.create("project", { title, ...shape, sort_key: placement.key });
      for (const row of placement.rekey) await store.edit("project", row.id, { sort_key: row.key });
      return created;
    });
    select({ kind: "project", id });
  }

  const groupProps = (kind: ProjectKind, group: readonly Project[]) => ({
    kind,
    group,
    last: projects.length === 1,
    view,
    naming: naming === kind,
    onName: () => setNaming(kind),
    onNamed: (title: string) => (title ? void create(kind, title) : setNaming(undefined)),
    onSelect: (id: string) => select({ kind: "project", id }),
    onMove: (id: string, toIndex: number) => void move(group, id, toIndex),
  });

  return (
    <Sidebar>
      {/* On macOS this is the window's title bar, under the traffic lights. */}
      <SidebarHeader data-tauri-drag-region className="h-[44px] justify-center">
        <div data-tauri-drag-region className="flex items-center">
          <span data-tauri-drag-region className="px-2 font-medium mac:hidden">
            Regroup
          </span>
          <button
            type="button"
            data-tap
            title={isMobile ? "Search" : "Search (⌘K)"}
            aria-label="Search"
            onClick={() => {
              setOpenMobile(false);
              runCommand("open-command-menu");
            }}
            className="ml-auto grid size-7 place-items-center rounded text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          >
            <Search className="size-4" />
          </button>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton data-tap isActive={view.kind === "me"} onClick={() => select({ kind: "me" })}>
                <Sun />
                <span>What's on</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <ProjectGroup {...groupProps("area", areas)} />
        <ProjectGroup {...groupProps("project", onlyProjects)} />
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton data-tap isActive={view.kind === "timeline"} onClick={() => select({ kind: "timeline" })}>
                <ChartGantt />
                <span>Timeline</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton data-tap isActive={view.kind === "trash"} onClick={() => select({ kind: "trash" })}>
                <Trash2 />
                <span>Bin</span>
              </SidebarMenuButton>
              {trashed > 0 && <SidebarMenuBadge className="top-1/2! -translate-y-1/2">{trashed}</SidebarMenuBadge>}
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <AccountMenu account={account} />
        <SyncStatus />
      </SidebarFooter>
    </Sidebar>
  );
}

type GroupProps = {
  kind: ProjectKind;
  group: readonly Project[];
  /** Whether this is the space's only area or project, which can't be deleted. */
  last: boolean;
  view: View;
  naming: boolean;
  onName: () => void;
  onNamed: (title: string) => void;
  onSelect: (id: string) => void;
  onMove: (id: string, toIndex: number) => void;
};

// Areas, or projects: a heading with + to add one, and the list, dragged
// (or moved with ⌥↑ and ⌥↓) into order among its own kind.
function ProjectGroup({ kind, group, last, view, naming, onName, onNamed, onSelect, onMove }: GroupProps) {
  // A short drag with the mouse, or a press and hold on a touch screen, so clicks and scrolling still work.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );
  const add = kind === "area" ? "New area" : "New project";
  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    onMove(String(active.id), group.findIndex((p) => p.id === over.id));
  }
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{kind === "area" ? "Areas" : "Projects"}</SidebarGroupLabel>
      {/* Centred on its heading, however tall a finger needs it. */}
      <SidebarGroupAction data-tap title={add} onClick={onName} className="top-6 -translate-y-1/2">
        <Plus />
        <span className="sr-only">{add}</span>
      </SidebarGroupAction>
      <SidebarGroupContent>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={group.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <SidebarMenu>
              {group.map((project, index) => (
                <SortableProject
                  key={project.id}
                  project={project}
                  last={last}
                  active={sameView(view, { kind: "project", id: project.id })}
                  onSelect={() => onSelect(project.id)}
                  onMove={(by) => {
                    refocus = project.id;
                    onMove(project.id, index + by);
                  }}
                />
              ))}
              {naming && (
                <SidebarMenuItem>
                  <NewProjectName kind={kind} onDone={onNamed} />
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SortableContext>
        </DndContext>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

// The name of an area or project about to be made: Enter makes it, Escape or an empty field doesn't.
function NewProjectName({ kind, onDone }: { kind: ProjectKind; onDone: (title: string) => void }) {
  const [title, setTitle] = useState("");
  const done = useRef(false);
  const finish = (text: string) => {
    if (done.current) return;
    done.current = true;
    onDone(text.trim());
  };
  return (
    <input
      autoFocus
      aria-label={kind === "area" ? "New area name" : "New project name"}
      placeholder={kind === "area" ? "Area name" : "Project name"}
      value={title}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={() => finish(title)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(title);
        if (e.key === "Escape") finish("");
      }}
      className="h-8 w-full rounded-md bg-sidebar-accent px-2 outline-none"
    />
  );
}

type RowProps = { project: Project; last: boolean; active: boolean; onSelect: () => void; onMove: (by: -1 | 1) => void };

// An area or project in the list: click to open it, drag it (or ⌥↑ and ⌥↓) to move it.
function SortableProject({ project, last, active, onSelect, onMove }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: project.id });
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (refocus !== project.id) return;
    refocus = undefined;
    button.current?.focus();
  }, [project.sortKey, project.id]);

  return (
    <SidebarMenuItem
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "z-10 opacity-80" : undefined}
    >
      <ProjectMenu project={project} last={last}>
        <SidebarMenuButton
          data-tap
          ref={button}
          isActive={active}
          onClick={onSelect}
          {...attributes}
          {...listeners}
          onKeyDown={(e) => {
            if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
            e.preventDefault();
            onMove(e.key === "ArrowUp" ? -1 : 1);
          }}
        >
          <ProjectIcon project={project} />
          <span className="truncate">{projectName(project)}</span>
        </SidebarMenuButton>
      </ProjectMenu>
    </SidebarMenuItem>
  );
}
