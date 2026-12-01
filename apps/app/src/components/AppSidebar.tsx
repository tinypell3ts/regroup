import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { moveTo, placeAt, type Project } from "@regroup/core";
import { ChartGantt, Inbox, Plus, Search, Trash2, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AccountMenu, type Account } from "@/components/AccountMenu";
import { ProjectMenu } from "@/components/ProjectMenu";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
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
  // A short drag with the mouse, or a press and hold on a touch screen, so clicks and scrolling still work.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  // + opens a field for the new project's name; Enter creates it.
  const [naming, setNaming] = useState(false);
  // New project in the command menu: the same field, with the sidebar open on a phone so it shows.
  useEffect(
    () =>
      onCommand("new-project", () => {
        if (isMobile) setOpenMobile(true);
        setNaming(true);
      }),
    [isMobile, setOpenMobile],
  );

  const trashed = useStoreQuery(async (store) => (await store.trash()).length, []) ?? 0;

  const select = (next: View) => {
    onSelect(next);
    setOpenMobile(false);
  };

  async function move(id: string, toIndex: number) {
    if (toIndex < 0 || toIndex >= projects.length) return;
    await change((store) => applyPlacement(store, "project", id, moveTo(projects, id, toIndex)));
  }

  async function newProject(title: string) {
    setNaming(false);
    const id = await change(async (store) => {
      const placement = placeAt(projects, projects.length);
      const created = await store.create("project", { title, status: "planned", sort_key: placement.key });
      for (const row of placement.rekey) await store.edit("project", row.id, { sort_key: row.key });
      return created;
    });
    select({ kind: "project", id });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    void move(String(active.id), projects.findIndex((p) => p.id === over.id));
  }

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
                <UserRound />
                <span>Me</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Projects</SidebarGroupLabel>
          <SidebarGroupAction data-tap title="New project" onClick={() => setNaming(true)}>
            <Plus />
            <span className="sr-only">New project</span>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={projects.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                <SidebarMenu>
                  {projects.map((project, index) => (
                    <SortableProject
                      key={project.id}
                      project={project}
                      last={projects.length === 1}
                      active={sameView(view, { kind: "project", id: project.id })}
                      onSelect={() => select({ kind: "project", id: project.id })}
                      onMove={(by) => {
                        refocus = project.id;
                        void move(project.id, index + by);
                      }}
                    />
                  ))}
                  {naming && (
                    <SidebarMenuItem>
                      <NewProjectName onDone={(title) => (title ? void newProject(title) : setNaming(false))} />
                    </SidebarMenuItem>
                  )}
                </SidebarMenu>
              </SortableContext>
            </DndContext>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton data-tap isActive={view.kind === "timeline"} onClick={() => select({ kind: "timeline" })}>
                <ChartGantt />
                <span>Timeline</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton data-tap isActive={view.kind === "no-project"} onClick={() => select({ kind: "no-project" })}>
                <Inbox />
                <span>Inbox</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton data-tap isActive={view.kind === "trash"} onClick={() => select({ kind: "trash" })}>
                <Trash2 />
                <span>Bin</span>
              </SidebarMenuButton>
              {trashed > 0 && <SidebarMenuBadge>{trashed}</SidebarMenuBadge>}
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

// The name of a project about to be made: Enter makes it, Escape or an empty field doesn't.
function NewProjectName({ onDone }: { onDone: (title: string) => void }) {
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
      aria-label="New project name"
      placeholder="Project name"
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

// A project in the list: click to open it, drag it (or ⌥↑ and ⌥↓) to move it.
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
          <ProjectStatusIcon status={project.status} />
          <span className="truncate">{project.title || "Untitled project"}</span>
        </SidebarMenuButton>
      </ProjectMenu>
    </SidebarMenuItem>
  );
}
