import { localToday, type Project } from "@regroup/core";
import { Plus } from "lucide-react";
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
import { addParagraphs } from "@/lib/paragraphs";
import { isMacOS } from "@/lib/platform";

// A pill's outline around a picker, as on a project's page.
const HOLDER = "flex h-8 items-center rounded-full border bg-background/60 px-1.5 text-sm pointer-coarse:h-12";

// The project last added to from here, remembered on this device.
const PROJECT_KEY = "regroup.add-task.project";

function lastProject(): string | null {
  try {
    return localStorage.getItem(PROJECT_KEY);
  } catch {
    return null;
  }
}

function rememberProject(id: string | null): void {
  try {
    if (id) localStorage.setItem(PROJECT_KEY, id);
  } catch {
    // Not remembered.
  }
}

/** The project to start on: the one last used if it's still there, else the first, else the Inbox. */
function startingProject(projects: readonly Project[], last: string | null): string | null {
  return projects.find((p) => p.id === last)?.id ?? projects[0]?.id ?? null;
}

// The round + at the bottom right of Me, and the form it opens: a task's
// title, a description, its day (today, to start with) and its project.
// Enter in the title, or ⌘Enter (Ctrl+Enter) anywhere, adds it; C opens it.
export function AddTask({ projects }: { projects: readonly Project[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [words, setWords] = useState("");
  const [day, setDay] = useState(localToday);
  const [projectId, setProjectId] = useState<string | null>(null);
  useBackButton(open, () => setOpen(false));
  useEffect(() => onCommand("new-item", () => setOpen(true)), []);
  // Each time it opens: no title, today, and the project last added to.
  useEffect(() => {
    if (!open) return;
    setTitle("");
    setWords("");
    setDay(localToday());
    setProjectId(startingProject(projects, lastProject()));
    // Only on opening, not as projects change underneath.
  }, [open]);

  const add = async () => {
    const typed = title.trim();
    if (!typed) return;
    const id = await change((store) => store.addTask(projectId, "todo", { title: typed, due_date: day }));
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
          <DialogDescription className="sr-only">A task's title, description, the day it's due and its project</DialogDescription>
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
          <Textarea value={words} placeholder="Add a description…" aria-label="Description" className="min-h-20" onChange={(e) => setWords(e.target.value)} onKeyDown={addOnModEnter} />
          <div className="flex flex-wrap items-center gap-2">
            <div className={HOLDER}>
              <DatePicker value={day} label="Due" className="rounded-full" onChange={(picked) => picked && setDay(picked)} />
            </div>
            <div className={HOLDER}>
              <ProjectPicker value={projectId} projects={projects} inbox={projects.length === 0} onChange={setProjectId} />
            </div>
            <Button data-tap className="ml-auto" disabled={!title.trim()} onClick={() => void add()}>
              Add task
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
