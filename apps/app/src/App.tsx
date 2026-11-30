import { useEffect, useRef, useState } from "react";
import type { Account } from "@/components/AccountMenu";
import { AppSidebar } from "@/components/AppSidebar";
import { BackButton } from "@/components/BackButton";
import { CommandMenu } from "@/components/CommandMenu";
import { ItemDetail } from "@/components/ItemDetail";
import { NoProjectView } from "@/components/NoProjectView";
import { ProjectView } from "@/components/ProjectView";
import { SpaceTimeline } from "@/components/SpaceTimeline";
import { TrashView } from "@/components/TrashView";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { isTyping, runCommand } from "@/lib/commands";
import { isMacOS } from "@/lib/platform";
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
  // What's open in the panel: beside the main area, or the whole screen on a phone.
  const [opened, setOpened] = useState<Opened>();
  const openItem = opened?.kind === "item" ? opened.id : undefined;
  const setOpenItem = (id: string | undefined) => setOpened(id === undefined ? undefined : { kind: "item", id });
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

  // The keyboard, when you're not typing: C adds an item, V switches a
  // project between its list and its timeline, ↑ and ↓ move through the
  // list (Enter opens the item), Escape closes the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        runCommand("new-item");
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

  const select = (next: View) => {
    setPicked(next);
    setOpened(undefined);
  };
  const close = () => setOpened(undefined);
  const detail = opened?.kind === "item" && <ItemDetail itemId={opened.id} onOpen={setOpenItem} onClose={close} />;

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar projects={projects} view={view} onSelect={select} account={account} />
        <CommandMenu projects={projects} onSelect={select} account={account} />
        <BackButton panelOpen={opened !== undefined} closePanel={close} />
        <SidebarInset className="min-w-0 flex-row">
          <div className="flex min-w-0 flex-1 flex-col">
            {view.kind === "trash" ? (
              <TrashView />
            ) : view.kind === "timeline" ? (
              <SpaceTimeline onOpen={(id) => select({ kind: "project", id })} />
            ) : view.kind === "project" ? (
              // Empty for the moment between making a project and the list showing it.
              project && <ProjectView project={project} openId={openItem} onOpen={setOpenItem} onOpenProject={(id) => select({ kind: "project", id })} />
            ) : (
              <NoProjectView openId={openItem} onOpen={setOpenItem} />
            )}
          </div>
          {!isMobile && detail && <aside className="flex w-[400px] shrink-0 flex-col border-l">{detail}</aside>}
        </SidebarInset>
        {isMobile && (
          <Sheet open={opened !== undefined} onOpenChange={(open) => !open && close()}>
            <SheetContent side="right" showCloseButton={false} className="w-full! max-w-none! gap-0 p-0">
              <SheetTitle className="sr-only">Task</SheetTitle>
              <SheetDescription className="sr-only">The task's details and steps</SheetDescription>
              {detail}
            </SheetContent>
          </Sheet>
        )}
      </SidebarProvider>
    </TooltipProvider>
  );
}
