import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { moveTo, placeAt, type Project } from "@tiny-planner/core";
import { Inbox, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { applyPlacement, change } from "@/lib/change";

type Props = {
  projects: readonly Project[];
  /** The project shown, or null for items in no project. */
  selected: string | null;
  onSelect: (id: string | null) => void;
};

// After a keyboard move re-renders the list, focus goes back to the project moved.
let refocus: string | undefined;

export function AppSidebar({ projects, selected, onSelect }: Props) {
  const { setOpenMobile } = useSidebar();
  // A short drag with the mouse, or a press and hold on a touch screen, so clicks and scrolling still work.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  // + opens a field for the new project's name; Enter creates it.
  const [naming, setNaming] = useState(false);

  const select = (id: string | null) => {
    onSelect(id);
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
    select(id);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    void move(String(active.id), projects.findIndex((p) => p.id === over.id));
  }

  return (
    <Sidebar>
      {/* On macOS this is the window's title bar, under the traffic lights. */}
      <SidebarHeader data-tauri-drag-region className="h-[44px] justify-center">
        <span data-tauri-drag-region className="px-2 font-medium mac:hidden">
          Tiny Planner
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Projects</SidebarGroupLabel>
          <SidebarGroupAction title="New project" onClick={() => setNaming(true)}>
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
                      active={project.id === selected}
                      onSelect={() => select(project.id)}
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
              <SidebarMenuButton isActive={selected === null} onClick={() => select(null)}>
                <Inbox />
                <span>No project</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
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

type RowProps = { project: Project; active: boolean; onSelect: () => void; onMove: (by: -1 | 1) => void };

// A project in the list: click to open it, drag it (or ⌥↑ and ⌥↓) to move it.
function SortableProject({ project, active, onSelect, onMove }: RowProps) {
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
      <SidebarMenuButton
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
    </SidebarMenuItem>
  );
}
