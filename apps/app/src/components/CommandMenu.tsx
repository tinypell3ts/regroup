import type { Project } from "@regroup/core";
import { ArrowRightLeft, ChartGantt, Inbox, LayoutList, ListTodo, NotebookPen, StickyNote, LogIn, LogOut, Plus, Scan, SquarePen, Trash2, UserPlus, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Account } from "@/components/AccountMenu";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { switchSpace } from "@/lib/account";
import { useBackButton } from "@/lib/back";
import { onCommand, runCommand, type Command as AppCommand } from "@/lib/commands";
import { isMacOS } from "@/lib/platform";
import type { View } from "@/lib/view";
import { resetZoom, zoomIn, zoomOut } from "@/lib/zoom";

type Props = {
  projects: readonly Project[];
  /** A note is open in the panel, so it can be made a task. */
  noteOpen: boolean;
  onSelect: (view: View) => void;
  account: Account;
};

const mod = isMacOS ? "⌘" : "Ctrl+";

// ⌘K (Ctrl+K elsewhere), from anywhere: go to a project, No project or
// the Trash, or make an item or a project.
export function CommandMenu({ projects, onSelect, account, noteOpen }: Props) {
  const [open, setOpen] = useState(false);
  // What to do once the menu has closed. It runs in place of focus going
  // back to where it was, so a field it opens keeps its focus.
  const then = useRef<() => void>(undefined);
  useBackButton(open, () => setOpen(false));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(isMacOS ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      setOpen((wasOpen) => !wasOpen);
    };
    window.addEventListener("keydown", onKey);
    const stop = onCommand("open-command-menu", () => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, []);

  const choose = (action: () => void) => {
    then.current = action;
    setOpen(false);
  };
  const go = (view: View) => choose(() => onSelect(view));
  const run = (command: AppCommand) => choose(() => runCommand(command));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        className="top-1/4 translate-y-0 overflow-hidden rounded-xl! p-0"
        onCloseAutoFocus={(e) => {
          const action = then.current;
          then.current = undefined;
          if (!action) return;
          e.preventDefault();
          action();
        }}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Find a project, or what you want to do</DialogDescription>
        <Command>
          <CommandInput placeholder="Find a project, or what you want to do" />
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
            <CommandGroup heading="Do">
              <CommandItem onSelect={() => run("new-item")}>
                <SquarePen />
                New task
                <CommandShortcut>C</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run("new-note")}>
                <NotebookPen />
                New note
                <CommandShortcut>N</CommandShortcut>
              </CommandItem>
              {noteOpen && (
                <CommandItem onSelect={() => run("make-task")}>
                  <SquarePen />
                  Make a task from this note
                  <CommandShortcut>T</CommandShortcut>
                </CommandItem>
              )}
              <CommandItem onSelect={() => run("new-section")}>
                <LayoutList />
                New section
                <CommandShortcut>S</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run("new-project")}>
                <Plus />
                New project
              </CommandItem>
              <CommandItem onSelect={() => run("toggle-timeline")}>
                <ChartGantt />
                Switch between list and timeline
                <CommandShortcut>V</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run("invite")}>
                <UserPlus />
                Invite to {account.space.name}…
              </CommandItem>
              <CommandItem onSelect={() => run("join-space")}>
                <LogIn />
                Join a space…
              </CommandItem>
              <CommandItem onSelect={() => run("sign-out")}>
                <LogOut />
                Sign out…
              </CommandItem>
            </CommandGroup>
            <CommandGroup heading="View">
              <CommandItem onSelect={() => run("show-tasks")}>
                <ListTodo />
                Show tasks
                <CommandShortcut>1</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run("show-notes")}>
                <StickyNote />
                Show notes
                <CommandShortcut>2</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => choose(zoomIn)}>
                <ZoomIn />
                Zoom in
                <CommandShortcut>{mod}+</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => choose(zoomOut)}>
                <ZoomOut />
                Zoom out
                <CommandShortcut>{mod}−</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => choose(resetZoom)}>
                <Scan />
                Actual size
                <CommandShortcut>{mod}0</CommandShortcut>
              </CommandItem>
            </CommandGroup>
            {account.spaces.length > 1 && (
              <CommandGroup heading="Spaces">
                {account.spaces
                  .filter((space) => space.id !== account.space.id)
                  .map((space) => (
                    <CommandItem key={space.id} value={`switch to ${space.name} ${space.id}`} onSelect={() => choose(() => void switchSpace(space.id))}>
                      <ArrowRightLeft />
                      Switch to {space.name}
                    </CommandItem>
                  ))}
              </CommandGroup>
            )}
            <CommandGroup heading="Go to">
              {projects.map((project) => (
                <CommandItem key={project.id} value={`${project.title ?? ""} ${project.id}`} onSelect={() => go({ kind: "project", id: project.id })}>
                  <ProjectStatusIcon status={project.status} />
                  {project.title || "Untitled project"}
                </CommandItem>
              ))}
              <CommandItem onSelect={() => go({ kind: "timeline" })}>
                <ChartGantt />
                Timeline
              </CommandItem>
              <CommandItem onSelect={() => go({ kind: "no-project" })}>
                <Inbox />
                Inbox
              </CommandItem>
              <CommandItem onSelect={() => go({ kind: "trash" })}>
                <Trash2 />
                Bin
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
