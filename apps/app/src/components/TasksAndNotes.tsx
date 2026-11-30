import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { change } from "@/lib/change";
import { onCommand } from "@/lib/commands";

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
  return [tab, pick];
}

type Props = { tab: Tab; onTab: (tab: Tab) => void; tasks: ReactNode; notes: ReactNode };

// A project's two tabs. Both stay mounted, so the task list hears C even
// while Notes is showing.
export function TasksAndNotes({ tab, onTab, tasks, notes }: Props) {
  return (
    <Tabs value={tab} onValueChange={(value) => onTab(value === "notes" ? "notes" : "tasks")} className="gap-3">
      <div className="mx-auto w-full max-w-3xl px-4">
        <TabsList variant="line">
          <TabsTrigger data-tap value="tasks" title="Tasks (1)">
            Tasks
          </TabsTrigger>
          <TabsTrigger data-tap value="notes" title="Notes (2)">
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
