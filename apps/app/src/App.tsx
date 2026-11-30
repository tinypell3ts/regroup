import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Account } from "@/components/AccountMenu";
import { AppSidebar } from "@/components/AppSidebar";
import { BackButton } from "@/components/BackButton";
import { CommandMenu } from "@/components/CommandMenu";
import { ItemDetail } from "@/components/ItemDetail";
import { NoProjectView } from "@/components/NoProjectView";
import { NoteDetail } from "@/components/NoteDetail";
import { ProjectView } from "@/components/ProjectView";
import { SaveToRegroup } from "@/components/SaveToRegroup";
import { SpaceTimeline } from "@/components/SpaceTimeline";
import { showNotes } from "@/components/TasksAndNotes";
import { ThemePicker } from "@/components/ThemePicker";
import { TrashView } from "@/components/TrashView";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { beforeCommands, isTyping, runCommand, type Command } from "@/lib/commands";
import { isMacOS } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { resetZoom, zoomIn, zoomOut } from "@/lib/zoom";
import { useStoreQuery } from "@/lib/use-store-query";
import type { Opened, View } from "@/lib/view";

export function App({ account }: { account: Account }) {
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  // Until you pick something, or once the project you picked is deleted, the first project is shown.
  const [picked, setPicked] = useState<View>();
  const pickedProject = picked?.kind === "project" ? projects.find((p) => p.id === picked.id) : undefined;
  // A project just made isn't in the list until the query runs again, so
  // it's only gone once the list has shown it and then lost it.
  const seen = useRef(new Set<string>());
  for (const p of projects) seen.current.add(p.id);
  const pickedGone = picked?.kind === "project" && !pickedProject && seen.current.has(picked.id);
  const first = projects[0];
  const view: View = picked && !pickedGone ? picked : first ? { kind: "project", id: first.id } : { kind: "no-project" };
  const project = view.kind === "project" ? projects.find((p) => p.id === view.id) : undefined;
  // What's open: a task fills the main area; a note is in the panel beside it, or the whole screen on a phone.
  const [opened, setOpened] = useState<Opened>();
  const openItem = opened?.kind === "item" ? opened.id : undefined;
  const setOpenItem = (id: string | undefined) => setOpened(id === undefined ? undefined : { kind: "item", id });
  const openNote = opened?.kind === "note" ? opened.id : undefined;
  const setOpenNote = useCallback((id: string) => setOpened({ kind: "note", id }), []);
  const isMobile = useIsMobile();

  // The project you picked was deleted (here or on another device): back to the first, with the panel closed.
  useEffect(() => {
    if (!pickedGone) return;
    setPicked(undefined);
    setOpened(undefined);
  }, [pickedGone]);

  // Zoom, as in a browser: ⌘+ and ⌘− (Ctrl on Windows and Android), ⌘0 for actual size. Works while typing too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(isMacOS ? e.metaKey : e.ctrlKey) || e.altKey) return;
      const zoom = e.key === "=" || e.key === "+" ? zoomIn : e.key === "-" || e.key === "_" ? zoomOut : e.key === "0" ? resetZoom : undefined;
      if (!zoom) return;
      e.preventDefault();
      zoom();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The keyboard, when you're not typing: C adds a task, N a note and S a
  // section of a project's notes, T makes the open note a task, 1 and 2
  // show a project's tasks and notes, V switches its tasks between list
  // and timeline, ↑ and ↓ move through the list (Enter opens the task),
  // Escape closes the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        runCommand("new-item");
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        runCommand("new-note");
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        runCommand("make-task");
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        runCommand("new-section");
      } else if (e.key === "1" || e.key === "2") {
        e.preventDefault();
        runCommand(e.key === "1" ? "show-tasks" : "show-notes");
      } else if (e.key === "v" || e.key === "V") {
        e.preventDefault();
        runCommand("toggle-timeline");
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const titles = [...document.querySelectorAll<HTMLElement>("[data-item-list] [data-item-title]")];
        if (titles.length === 0) return;
        e.preventDefault();
        const at = titles.findIndex((t) => t === document.activeElement);
        const next = at < 0 ? (e.key === "ArrowDown" ? 0 : titles.length - 1) : Math.min(titles.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)));
        titles[next]?.focus();
      } else if (e.key === "Escape") {
        setOpened(undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A command for the page behind an open task (C, N, 1, V…) closes the task first, so it acts where you can see it.
  const taskOpen = opened?.kind === "item";
  useEffect(
    () =>
      beforeCommands((command) => {
        if (taskOpen && PAGE_COMMANDS.has(command)) flushSync(() => setOpened(undefined));
      }),
    [taskOpen],
  );

  const select = (next: View) => {
    setPicked(next);
    setOpened(undefined);
  };
  const close = () => setOpened(undefined);
  const openProject = (id: string | null) => select(id === null ? { kind: "no-project" } : { kind: "project", id });
  const detail = opened?.kind === "note" ? <NoteDetail key={opened.id} noteId={opened.id} onOpenTask={setOpenItem} onClose={close} /> : undefined;

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar projects={projects} view={view} onSelect={select} account={account} />
        <CommandMenu
          projects={projects}
          onSelect={select}
          onFind={(found, projectId) => {
            setPicked(projectId === null ? { kind: "no-project" } : { kind: "project", id: projectId });
            setOpened(found);
            if (found.kind === "note") showNotes();
          }}
          account={account}
          noteOpen={opened?.kind === "note"}
        />
        <ThemePicker />
        <SaveToRegroup
          projects={projects}
          onSaved={(projectId) => {
            select(projectId === null ? { kind: "no-project" } : { kind: "project", id: projectId });
            showNotes();
          }}
        />
        <BackButton panelOpen={opened !== undefined} closePanel={close} />
        <SidebarInset className="min-w-0 flex-row">
          {opened?.kind === "item" && (
            <div className="flex min-w-0 flex-1 flex-col">
              <ItemDetail key={opened.id} itemId={opened.id} onOpen={setOpenItem} onOpenNote={setOpenNote} onOpenProject={openProject} onClose={close} />
            </div>
          )}
          {/* Kept behind an open task, so its tabs, list and timeline are as you left them. */}
          <div className={cn("flex min-w-0 flex-1 flex-col", taskOpen && "hidden")}>
            {view.kind === "trash" ? (
              <TrashView />
            ) : view.kind === "timeline" ? (
              <SpaceTimeline onOpen={(id) => select({ kind: "project", id })} />
            ) : view.kind === "project" ? (
              // Empty for the moment between making a project and the list showing it.
              project && (
                <ProjectView
                  project={project}
                  openId={openItem}
                  onOpen={setOpenItem}
                  openNoteId={openNote}
                  onOpenNote={setOpenNote}
                  onOpenProject={openProject}
                />
              )
            ) : (
              <NoProjectView openId={openItem} onOpen={setOpenItem} openNoteId={openNote} onOpenNote={setOpenNote} />
            )}
          </div>
          {!isMobile && detail && <aside className="flex w-[400px] shrink-0 flex-col border-l">{detail}</aside>}
        </SidebarInset>
        {isMobile && (
          <Sheet open={opened?.kind === "note"} onOpenChange={(open) => !open && close()}>
            <SheetContent side="right" showCloseButton={false} className="w-full! max-w-none! gap-0 p-0">
              <SheetTitle className="sr-only">Note</SheetTitle>
              <SheetDescription className="sr-only">The note's words</SheetDescription>
              {detail}
            </SheetContent>
          </Sheet>
        )}
      </SidebarProvider>
    </TooltipProvider>
  );
}

// Commands that act on the project page, not on an open task.
const PAGE_COMMANDS: ReadonlySet<Command> = new Set<Command>(["new-item", "new-note", "new-section", "toggle-timeline", "show-tasks", "show-notes"]);
