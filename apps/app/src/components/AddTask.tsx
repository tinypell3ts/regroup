import { claimsOnPick, localToday, type Project } from "@regroup/core";
import { Plus, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { DatePicker } from "@/components/DatePicker";
import { ProjectPicker } from "@/components/ProjectPicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { onCommand } from "@/lib/commands";
import { openDoc } from "@/lib/doc";
import { lastProject, rememberProject } from "@/lib/last-project";
import { addParagraphs } from "@/lib/paragraphs";
import { isMacOS } from "@/lib/platform";
import { AssigneePicker } from "@/components/Assignee";
import { usePeopleHere } from "@/lib/account";
import { cn } from "@/lib/utils";

// A pill's outline around a picker, as on a project's page.
const HOLDER = "flex h-8 items-center rounded-full border bg-background/60 px-1.5 text-sm pointer-coarse:h-12";

// The round + at the bottom right of What's on, and the form it opens: a
// task's title, a description, whether it's for today (yes, to start
// with), a due date only if you give it one, and its area or project. A
// task only gets a deadline when it has one.
// Enter in the title, or ⌘Enter (Ctrl+Enter) anywhere, adds it; C opens it.
export function AddTask({ projects }: { projects: readonly Project[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [words, setWords] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [today, setToday] = useState(true);
  const { members, shared } = usePeopleHere();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  useBackButton(open, () => setOpen(false));
  useEffect(() => onCommand("new-item", () => setOpen(true)), []);
  // Each time it opens: no title, today, and the project last added to.
  useEffect(() => {
    if (!open) return;
    setTitle("");
    setWords("");
    setDay(null);
    setToday(true);
    setProjectId(lastProject(projects));
    setAssigneeId(null);
    // Only on opening, not as projects change underneath.
  }, [open]);

  const add = async () => {
    const typed = title.trim();
    // Until the space's first project arrives, there's nowhere to put it.
    if (!typed || !projectId) return;
    const id = await change(async (store) => {
      const made = await store.addTask(projectId, "todo", { title: typed, due_date: day, assignee_id: assigneeId });
      if (today) await store.pick(made, localToday(), claimsOnPick({ assigneeId }, members));
      return made;
    });
    rememberProject(projectId);
    setOpen(false);
    // The description is the task's own document, as if typed on its page.
    if (words.trim()) addParagraphs(await openDoc(id), words);
  };
  const addOnModEnter = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" || !(isMacOS ? e.metaKey : e.ctrlKey)) return;
    e.preventDefault();
    void add();
  };

  return (
    <>
      <Button
        data-tap
        size="icon"
        aria-label="New task"
        onClick={() => setOpen(true)}
        className="fixed right-6 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 size-12 rounded-full shadow-lg pointer-coarse:size-14"
      >
        <Plus className="size-6" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-1/4 max-w-md translate-y-0">
          <DialogTitle>New task</DialogTitle>
          <DialogDescription className="sr-only">A task's title, description, whether it's for today, when it's due and where it goes</DialogDescription>
          <Input
            autoFocus
            value={title}
            placeholder="Task title"
            aria-label="Task title"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              void add();
            }}
          />
          <Textarea value={words} placeholder="Add a description…" aria-label="Description" className="min-h-20 resize-none" onChange={(e) => setWords(e.target.value)} onKeyDown={addOnModEnter} />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-tap
              aria-pressed={today}
              onClick={() => setToday((on) => !on)}
              className={cn(HOLDER, "gap-1.5 px-3", today ? "border-[var(--warning)] text-foreground" : "text-muted-foreground")}
            >
              <Sun className={cn("size-4", today && "text-[var(--warning)]")} />
              Today
            </button>
            <div className={HOLDER}>
              <DatePicker value={day} label="Due" placeholder="Due" className="rounded-full" onChange={setDay} />
            </div>
            <div className={HOLDER}>
              <ProjectPicker value={projectId} projects={projects} onChange={setProjectId} />
            </div>
            {/* In a shared space only; it starts on Anyone. */}
            {shared && (
              <div className={HOLDER}>
                <AssigneePicker value={assigneeId} onChange={setAssigneeId} />
              </div>
            )}
            <Button data-tap className="ml-auto" disabled={!title.trim() || !projectId} onClick={() => void add()}>
              Add task
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
