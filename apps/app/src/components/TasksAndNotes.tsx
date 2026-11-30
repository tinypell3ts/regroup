import { useEffect, useRef, useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { change } from "@/lib/change";
import { isTyping, onCommand, runCommand } from "@/lib/commands";
import { linkFrom, makeLinkNote } from "@/lib/link-notes";
import { PILL } from "@/lib/pill";
import { isMacOS } from "@/lib/platform";
import { cn } from "@/lib/utils";

export type Tab = "tasks" | "notes";

const TAB_KEY = "regroup.tab";

// Tasks or Notes, remembered on each device.
function savedTab(): Tab {
  try {
    return localStorage.getItem(TAB_KEY) === "notes" ? "notes" : "tasks";
  } catch {
    return "tasks";
  }
}

/** Shows Notes: on the page open now, and on the next one opened. */
export function showNotes(): void {
  try {
    localStorage.setItem(TAB_KEY, "notes");
  } catch {
    // Storage can be unavailable; the page open now still switches.
  }
  runCommand("show-notes");
}

/**
 * Which tab a project (or the Inbox) shows, and the commands that switch
 * it: 1 and 2, C (a new task is on Tasks), S (a new section is on Notes)
 * and N, which makes a note here and opens it.
 */
export function useTab(projectId: string | null, onOpenNote: (id: string) => void): [Tab, (tab: Tab) => void] {
  const [tab, setTab] = useState<Tab>(savedTab);
  const pick = (next: Tab) => {
    setTab(next);
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      // Storage can be unavailable; the choice just isn't remembered.
    }
  };
  useEffect(() => onCommand("show-tasks", () => pick("tasks")), []);
  useEffect(() => onCommand("show-notes", () => pick("notes")), []);
  useEffect(() => onCommand("new-item", () => pick("tasks")), []);
  // The Inbox has no sections.
  useEffect(() => onCommand("new-section", () => projectId !== null && pick("notes")), [projectId]);
  useEffect(
    () =>
      onCommand("new-note", () => {
        pick("notes");
        change((store) => store.addNote(projectId))
          .then(onOpenNote)
          .catch((e: unknown) => console.error("new note:", e));
      }),
    [projectId, onOpenNote],
  );
  usePastedLinks((url) => {
    pick("notes");
    void makeLinkNote(projectId, url);
  });
  return [tab, pick];
}

// A link pasted (⌘V, Ctrl+V) or dragged in, anywhere but a text field,
// makes a note. With nothing to type in focused, the web view may not
// paste at all, so ⌘V first focuses a hidden field that takes the paste.
function usePastedLinks(onLink: (url: string) => void): void {
  const latest = useRef(onLink);
  latest.current = onLink;
  useEffect(() => {
    const catcher = document.createElement("textarea");
    catcher.setAttribute("aria-hidden", "true");
    catcher.tabIndex = -1;
    catcher.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0";
    document.body.append(catcher);
    let returnTo: HTMLElement | null = null;

    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "v" || !(isMacOS ? e.metaKey : e.ctrlKey) || e.altKey || isTyping(e.target)) return;
      returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      catcher.focus();
      // Nothing to paste: focus goes back anyway.
      setTimeout(() => {
        if (document.activeElement !== catcher) return;
        catcher.blur();
        returnTo?.focus();
      }, 100);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (e.target !== catcher && isTyping(e.target)) return;
      const url = e.clipboardData ? linkFrom(e.clipboardData) : undefined;
      if (e.target === catcher) {
        e.preventDefault();
        catcher.blur();
        returnTo?.focus();
      }
      if (url === undefined) return;
      e.preventDefault();
      latest.current(url);
    };
    // A link dragged in from a browser. Files dropped anywhere but a
    // note's panel are ignored, rather than opened in place of the app.
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("text/uri-list") || e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        return;
      }
      const url = e.dataTransfer ? linkFrom(e.dataTransfer) : undefined;
      if (url === undefined) return;
      e.preventDefault();
      latest.current(url);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      catcher.remove();
    };
  }, []);
}

type Props = { tab: Tab; onTab: (tab: Tab) => void; tasks: ReactNode; notes: ReactNode };

// Tasks and Notes as pill buttons, the one showing filled in.
const TAB = cn(PILL, "flex-none border-border text-muted-foreground data-active:border-transparent data-active:bg-muted data-active:text-foreground data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-muted");

// A project's two tabs. Both stay mounted, so the task list hears C even
// while Notes is showing.
export function TasksAndNotes({ tab, onTab, tasks, notes }: Props) {
  return (
    <Tabs value={tab} onValueChange={(value) => onTab(value === "notes" ? "notes" : "tasks")} className="gap-3">
      <div className="mx-auto w-full max-w-3xl px-4">
        <TabsList className="h-auto gap-2 bg-transparent p-0">
          <TabsTrigger data-tap value="tasks" title="Tasks (1)" className={TAB}>
            Tasks
          </TabsTrigger>
          <TabsTrigger data-tap value="notes" title="Notes (2)" className={TAB}>
            Notes
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent forceMount value="tasks" className="data-[state=inactive]:hidden">
        {tasks}
      </TabsContent>
      <TabsContent forceMount value="notes" className="data-[state=inactive]:hidden">
        {notes}
      </TabsContent>
    </Tabs>
  );
}
