import type { Project } from "@regroup/core";
import { ArrowRightLeft, ChartGantt, LayoutList, ListTodo, Moon, NotebookPen, Palette, StickyNote, Sun, LogIn, LogOut, Plus, Scan, SquarePen, Trash2, UserPlus, UserRound, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Account } from "@/components/AccountMenu";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { ProjectIcon } from "@/components/ProjectStatus";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { switchSpace, usePeopleHere } from "@/lib/account";
import { useBackButton } from "@/lib/back";
import { onCommand, runCommand, type Command as AppCommand } from "@/lib/commands";
import { noteName } from "@/lib/note-names";
import { isMacOS } from "@/lib/platform";
import { BLACK, PRESETS, WHITE, showTheme } from "@/lib/theme";
import { useStoreQuery } from "@/lib/use-store-query";
import type { Opened, View } from "@/lib/view";
import { resetZoom, zoomIn, zoomOut } from "@/lib/zoom";
import { projectName, turnIntoLabel } from "@/lib/project-name";
import { usePickedToday } from "@/lib/today";
import { searchScore } from "@/lib/search";

type Props = {
  projects: readonly Project[];
  /** A note is open, so it can be made a task. */
  noteOpen: boolean;
  /** The open task, which can be picked for today or given to someone. */
  openTaskId: string | undefined;
  /** The area or project on the page: its tasks and notes can be added to, and it can be turned into the other. */
  shown: Project | undefined;
  onSelect: (view: View) => void;
  /** Opens a task or note found by searching, in its project. */
  onFind: (found: Opened, projectId: string | null) => void;
  account: Account;
};

const mod = isMacOS ? "⌘" : "Ctrl+";

// ⌘K (Ctrl+K elsewhere), from anywhere: go to What's on, a project, the
// timeline or the Bin, find a task or note by its title, or do something.
export function CommandMenu({ projects, onSelect, onFind, account, noteOpen, openTaskId, shown }: Props) {
  const { shared } = usePeopleHere();
  const picked = usePickedToday();
  const taskOpen = openTaskId !== undefined;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  // Each time it opens, it starts empty.
  useEffect(() => {
    if (open) setSearch("");
  }, [open]);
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
        // Near the top on a phone, clear of the keyboard; a quarter down on a wider screen.
        className="top-[calc(env(safe-area-inset-top)+0.75rem)] translate-y-0 overflow-hidden rounded-xl! p-0 md:top-1/4"
        onCloseAutoFocus={(e) => {
          const action = then.current;
          then.current = undefined;
          if (!action) return;
          e.preventDefault();
          action();
        }}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Find a project, task or note, or what you want to do</DialogDescription>
        <Command filter={searchScore}>
          <CommandInput placeholder="Find a project, task or note, or what to do" value={search} onValueChange={setSearch} />
          <CommandList className="max-h-[40dvh] md:max-h-72">
            <CommandEmpty>Nothing matches.</CommandEmpty>
            <CommandGroup heading="Do">
              <CommandItem onSelect={() => run("new-item")}>
                <SquarePen />
                New task
                <CommandShortcut>C</CommandShortcut>
              </CommandItem>
              {shown && (
                <CommandItem onSelect={() => run("new-note")}>
                  <NotebookPen />
                  New note
                  <CommandShortcut>N</CommandShortcut>
                </CommandItem>
              )}
              {noteOpen && (
                <CommandItem onSelect={() => run("make-task")}>
                  <SquarePen />
                  Make a task from this note
                  <CommandShortcut>T</CommandShortcut>
                </CommandItem>
              )}
              {shown && (
                <CommandItem onSelect={() => run("new-section")}>
                  <LayoutList />
                  New section
                  <CommandShortcut>S</CommandShortcut>
                </CommandItem>
              )}
              <CommandItem
                onSelect={() =>
                  choose(() => {
                    onSelect({ kind: "me" });
                    // Once What's on is showing, so it can open the sheet.
                    requestAnimationFrame(() => runCommand("choose-today"));
                  })
                }
              >
                <Sun />
                Choose for today
              </CommandItem>
              {openTaskId !== undefined && (
                <CommandItem onSelect={() => run("do-today")}>
                  <Sun />
                  {picked.has(openTaskId) ? "Not today" : "Do today"}
                  <CommandShortcut>D</CommandShortcut>
                </CommandItem>
              )}
              {taskOpen && shared && (
                <CommandItem onSelect={() => run("give-to")}>
                  <UserRound />
                  Give to…
                  <CommandShortcut>A</CommandShortcut>
                </CommandItem>
              )}
              {shown && (
                <CommandItem onSelect={() => run("turn-into")}>
                  <ArrowRightLeft />
                  {turnIntoLabel(shown)}
                </CommandItem>
              )}
              <CommandItem onSelect={() => run("new-area")}>
                <Plus />
                New area
              </CommandItem>
              <CommandItem onSelect={() => run("new-project")}>
                <Plus />
                New project
              </CommandItem>
              {shown && shown.kind !== "area" && (
                <CommandItem onSelect={() => run("toggle-timeline")}>
                  <ChartGantt />
                  Switch between list and timeline
                  <CommandShortcut>V</CommandShortcut>
                </CommandItem>
              )}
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
              {shown && (
                <>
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
                </>
              )}
              <CommandItem onSelect={() => run("theme")}>
                <Palette />
                Theme…
              </CommandItem>
              <CommandItem onSelect={() => run("profile")}>
                <UserRound />
                Your profile…
              </CommandItem>
              {/* Each theme by name, once something's typed: "peach". */}
              {search.trim() !== "" && (
                <>
                  <CommandItem onSelect={() => choose(() => showTheme(BLACK))}>
                    <Moon />
                    Theme: Black
                  </CommandItem>
                  <CommandItem onSelect={() => choose(() => showTheme(WHITE))}>
                    <Sun />
                    Theme: White
                  </CommandItem>
                  {PRESETS.flatMap((preset) =>
                    [false, true].map((dark) => (
                      <CommandItem key={`${preset.name}${dark}`} onSelect={() => choose(() => showTheme({ kind: "gradient", from: preset.from, to: preset.to, dark }))}>
                        <Palette />
                        Theme: {preset.name}
                        {dark ? ", dark" : ""}
                      </CommandItem>
                    )),
                  )}
                </>
              )}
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
            {/* Only once something's typed, so the menu starts short. */}
            {search.trim() !== "" && <Found projects={projects} onFind={(found, projectId) => choose(() => onFind(found, projectId))} />}
            <CommandGroup heading="Go to">
              <CommandItem onSelect={() => go({ kind: "me" })}>
                <Sun />
                What's on
              </CommandItem>
              {projects.map((project) => (
                <CommandItem key={project.id} value={`${project.title ?? ""} ${project.id}`} onSelect={() => go({ kind: "project", id: project.id })}>
                  <ProjectIcon project={project} />
                  {projectName(project)}
                </CommandItem>
              ))}
              <CommandItem onSelect={() => go({ kind: "timeline" })}>
                <ChartGantt />
                Timeline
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

type FoundProps = { projects: readonly Project[]; onFind: (found: Opened, projectId: string | null) => void };

// Every task and note, by title, with where it is: what the menu filters
// as you type. Read only while searching.
function Found({ projects, onFind }: FoundProps) {
  const found = useStoreQuery(async (store) => {
    const [items, notes] = await Promise.all([store.items(), store.allNotes()]);
    return { items, notes };
  }, []);
  if (!found) return null;
  const placeOf = (projectId: string | null) => projectName(projects.find((p) => p.id === projectId));
  // A task or note in a deleted project (or, on its way to the Bin, in
  // none) is out of sight, so it isn't found either.
  const shown = new Set(projects.map((p) => p.id));
  const items = found.items.filter((item) => item.projectId !== null && shown.has(item.projectId));
  const notes = found.notes.filter((note) => note.projectId !== null && shown.has(note.projectId));
  return (
    <>
      <CommandGroup heading="Tasks">
        {items.map((item) => (
          <CommandItem key={item.id} value={`${item.title ?? ""} ${placeOf(item.projectId)} ${item.id}`} onSelect={() => onFind({ kind: "item", id: item.id }, item.projectId)}>
            <ItemStatusIcon status={item.status} />
            <span className="min-w-0 flex-1 truncate">{item.title || "Untitled"}</span>
            <span className="shrink-0 truncate text-xs text-muted-foreground">{placeOf(item.projectId)}</span>
          </CommandItem>
        ))}
      </CommandGroup>
      <CommandGroup heading="Notes">
        {notes.map((note) => (
          <CommandItem key={note.id} value={`${noteName(note) ?? ""} ${placeOf(note.projectId)} ${note.id}`} onSelect={() => onFind({ kind: "note", id: note.id }, note.projectId)}>
            <StickyNote />
            <span className="min-w-0 flex-1 truncate">{noteName(note) ?? "Untitled"}</span>
            <span className="shrink-0 truncate text-xs text-muted-foreground">{placeOf(note.projectId)}</span>
          </CommandItem>
        ))}
      </CommandGroup>
    </>
  );
}
