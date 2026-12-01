import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Account } from "@/components/AccountMenu";
import { AppSidebar } from "@/components/AppSidebar";
import { BackButton } from "@/components/BackButton";
import { markStartup, useOpened } from "@/lib/startup";
import {
  loadCommandMenu,
  loadItemDetail,
  loadNoteDetail,
  loadProfileDialog,
  loadProjectView,
  loadSaveToRegroup,
  loadSpaceTimeline,
  loadThemePicker,
  loadTrashView,
} from "@/lib/later";
import { WhatsOnView } from "@/components/WhatsOnView";
import { showNotes } from "@/components/TasksAndNotes";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { beforeCommands, isTyping, runCommand, type Command } from "@/lib/commands";
import { isMacOS } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { resetZoom, zoomIn, zoomOut } from "@/lib/zoom";
import { useStoreQuery } from "@/lib/use-store-query";
import { openOn, sameView, type Opened, type View } from "@/lib/view";

// Everything but What's on loads apart from it, so the app opens sooner:
// a page the first time it's opened, Search and the dialogs once the app
// has opened (and all of them in the background then).
const ItemDetail = lazy(() => loadItemDetail().then((m) => ({ default: m.ItemDetail })));
const NoteDetail = lazy(() => loadNoteDetail().then((m) => ({ default: m.NoteDetail })));
const ProjectView = lazy(() => loadProjectView().then((m) => ({ default: m.ProjectView })));
const SpaceTimeline = lazy(() => loadSpaceTimeline().then((m) => ({ default: m.SpaceTimeline })));
const TrashView = lazy(() => loadTrashView().then((m) => ({ default: m.TrashView })));
const CommandMenu = lazy(() => loadCommandMenu().then((m) => ({ default: m.CommandMenu })));
const ThemePicker = lazy(() => loadThemePicker().then((m) => ({ default: m.ThemePicker })));
const ProfileDialog = lazy(() => loadProfileDialog().then((m) => ({ default: m.ProfileDialog })));
const SaveToRegroup = lazy(() => loadSaveToRegroup().then((m) => ({ default: m.SaveToRegroup })));

export function App({ account }: { account: Account }) {
  // The app's first draw, before its data is in.
  useEffect(() => markStartup("app drawn"), []);
  const appOpened = useOpened();
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  // Until you pick something, or once the project you picked is deleted, Me is shown.
  const [picked, setPicked] = useState<View>();
  const pickedProject = picked?.kind === "project" ? projects.find((p) => p.id === picked.id) : undefined;
  // A project just made isn't in the list until the query runs again, so
  // it's only gone once the list has shown it and then lost it.
  const seen = useRef(new Set<string>());
  for (const p of projects) seen.current.add(p.id);
  const pickedGone = picked?.kind === "project" && !pickedProject && seen.current.has(picked.id);
  const view: View = picked && !pickedGone ? picked : { kind: "me" };
  const project = view.kind === "project" ? projects.find((p) => p.id === view.id) : undefined;
  // The tasks and notes opened one from another, the latest filling the
  // main area, with the page they started from kept behind them.
  const [trail, setTrail] = useState<readonly Opened[]>([]);
  const opened = trail.at(-1);
  const pageOpen = opened !== undefined;
  // Where the page behind was scrolled to, put back when you return to it.
  const pageScroll = useRef(0);
  // The row or card it was opened from, which has the focus again on returning.
  const openedFrom = useRef<Opened | undefined>(undefined);
  const nothingOpen = useRef(true);
  nothingOpen.current = !pageOpen;
  const open = useCallback((next: Opened) => {
    if (nothingOpen.current) {
      pageScroll.current = window.scrollY;
      openedFrom.current = next;
    }
    nothingOpen.current = false;
    setTrail((t) => openOn(t, next));
  }, []);
  const back = () => setTrail((t) => t.slice(0, -1));
  const closeAll = () => setTrail([]);
  const openItem = opened?.kind === "item" ? opened.id : undefined;
  const setOpenItem = useCallback((id: string) => open({ kind: "item", id }), [open]);
  const openNote = opened?.kind === "note" ? opened.id : undefined;
  const setOpenNote = useCallback((id: string) => open({ kind: "note", id }), [open]);
  // A task or note opens at its top; the page behind opens where you left
  // it, with the focus on what you opened, so ↑ and ↓ carry on from there.
  useLayoutEffect(() => {
    window.scrollTo(0, opened ? 0 : pageScroll.current);
    const from = openedFrom.current;
    if (opened || !from) return;
    openedFrom.current = undefined;
    const attribute = from.kind === "item" ? "data-item-title" : "data-note-card";
    document.querySelector<HTMLElement>(`[${attribute}="${CSS.escape(from.id)}"]`)?.focus({ preventScroll: true });
  }, [opened?.kind, opened?.id]);

  // The project you picked was deleted (here or on another device): back to the first, with nothing open over it.
  useEffect(() => {
    if (!pickedGone) return;
    setPicked(undefined);
    closeAll();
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
  // and timeline, D picks the open task for today (or not), A asks who's doing it, ↑ and ↓ move through the list (Enter opens the task),
  // Escape goes back from an open task or note.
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
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        runCommand("do-today");
      } else if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        runCommand("give-to");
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
        back();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A command for the page behind an open task or note (C, N, 1, V…) closes it first, so it acts where you can see it.
  useEffect(
    () =>
      beforeCommands((command) => {
        if (pageOpen && PAGE_COMMANDS.has(command)) flushSync(closeAll);
      }),
    [pageOpen],
  );

  // Another page: from its top, unless it's the one behind what's open.
  const select = (next: View) => {
    if (!sameView(next, view)) pageScroll.current = 0;
    setPicked(next);
    closeAll();
  };
  // Back to a project, and to one of its sections of notes if given. (A
  // task or note in no project is only on its way to the Bin: back to Me.)
  const openProject = (id: string | null, sectionId?: string) => {
    flushSync(() => select(placeOf(id)));
    if (sectionId === undefined) return;
    showNotes();
    // Once the Notes tab is showing.
    requestAnimationFrame(() => document.querySelector(`[data-section="${CSS.escape(sectionId)}"]`)?.scrollIntoView({ block: "start" }));
  };

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar projects={projects} view={view} onSelect={select} account={account} />
        {appOpened && (
          <Suspense fallback={null}>
            <CommandMenu
              projects={projects}
              onSelect={select}
              onFind={(found, projectId) => {
                const there = placeOf(projectId);
                open(found);
                if (!sameView(there, view)) pageScroll.current = 0;
                setPicked(there);
                if (found.kind === "note") showNotes();
              }}
              account={account}
              noteOpen={opened?.kind === "note"}
              shown={project}
              openTaskId={opened?.kind === "item" ? opened.id : undefined}
            />
            <ThemePicker />
            <ProfileDialog />
            <SaveToRegroup
              projects={projects}
              onSaved={(projectId) => {
                select({ kind: "project", id: projectId });
                showNotes();
              }}
            />
          </Suspense>
        )}
        <BackButton pageOpen={pageOpen} goBack={back} away={view.kind !== "me"} goHome={() => select({ kind: "me" })} />
        <SidebarInset className="min-w-0 flex-row">
          {opened && (
            <div className="flex min-w-0 flex-1 flex-col">
              <Suspense fallback={null}>
                {opened.kind === "item" ? (
                  <ItemDetail key={opened.id} itemId={opened.id} onOpen={setOpenItem} onOpenNote={setOpenNote} onOpenProject={openProject} onClose={back} />
                ) : (
                  <NoteDetail key={opened.id} noteId={opened.id} onOpenTask={setOpenItem} onOpenProject={openProject} onClose={back} />
                )}
              </Suspense>
            </div>
          )}
          {/* Kept behind an open task or note, so its tabs, list and timeline are as you left them. */}
          <div className={cn("flex min-w-0 flex-1 flex-col", pageOpen && "hidden")}>
            {view.kind === "me" ? (
              <WhatsOnView onOpen={setOpenItem} />
            ) : (
              <Suspense fallback={null}>
                {view.kind === "trash" ? (
                  <TrashView />
                ) : view.kind === "timeline" ? (
                  <SpaceTimeline onOpen={(id) => select({ kind: "project", id })} />
                ) : (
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
                )}
              </Suspense>
            )}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

// Where a task or note is: its project's page, or Me for one in none.
const placeOf = (projectId: string | null): View => (projectId === null ? { kind: "me" } : { kind: "project", id: projectId });

// Commands that act on the project page, not on an open task or note.
const PAGE_COMMANDS: ReadonlySet<Command> = new Set<Command>(["new-item", "new-note", "new-section", "toggle-timeline", "show-tasks", "show-notes"]);
