import { isFinished, type Item, type Note } from "@regroup/core";
import { SquarePen } from "lucide-react";
import { useEffect } from "react";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { AddLink, LinkedList, type Linked } from "@/components/Links";
import { Button } from "@/components/ui/button";
import { change } from "@/lib/change";
import { onCommand } from "@/lib/commands";
import { useStoreQuery } from "@/lib/use-store-query";

type Props = { note: Note; onOpenTask: (id: string) => void };

// A note's tasks: those linked to it, and those linked to its whole
// section, which it shows but can't unlink on its own. Any task can be
// linked, those in the note's project first, and Make a task (T) turns
// the note into a task linked to it.
export function NoteTasks({ note, onOpenTask }: Props) {
  const found = useStoreQuery(
    async (store) => {
      const [own, throughSection, all, projects] = await Promise.all([
        store.noteTasks(note.id),
        note.sectionId ? store.sectionTasks(note.sectionId) : Promise.resolve([]),
        store.items(),
        store.projects(),
      ]);
      return { own, throughSection, all, projects };
    },
    [note.id, note.sectionId],
  );

  const makeTask = () => {
    change((store) => store.makeTask(note.id))
      .then(onOpenTask)
      .catch((e: unknown) => console.error("making a task:", e));
  };
  useEffect(() => onCommand("make-task", makeTask), [note.id]);

  if (!found) return null;
  const { own, throughSection, all, projects } = found;
  const asTask = (task: Item): Linked => ({
    id: task.id,
    title: task.title || "Untitled",
    icon: <ItemStatusIcon status={task.status} />,
    finished: isFinished(task.status),
    place: task.projectId === note.projectId ? undefined : (projects.find((p) => p.id === task.projectId)?.title ?? undefined),
  });
  const ownIds = new Set(own.map((t) => t.id));
  const viaSection = throughSection.filter((t) => !ownIds.has(t.id));
  const linkedIds = new Set([...ownIds, ...viaSection.map((t) => t.id)]);
  const candidates = all
    .filter((t) => !linkedIds.has(t.id))
    .sort((a, b) => Number(b.projectId === note.projectId) - Number(a.projectId === note.projectId))
    .map(asTask);

  return (
    <section aria-label="Tasks" className="flex flex-col gap-1">
      <h3 className="font-medium">Tasks</h3>
      <LinkedList shown={own.map(asTask)} onOpen={onOpenTask} onRemove={(task) => void change((store) => store.unlinkNote(note.id, task.id))} removeLabel={(title) => `Unlink ${title}`} />
      {viaSection.length > 0 && (
        <ul className="flex flex-col">
          {viaSection.map((task) => (
            <li key={task.id}>
              <button type="button" onClick={() => onOpenTask(task.id)} className="flex min-h-8 w-full items-center gap-2 rounded px-1 text-left hover:bg-muted/40 pointer-coarse:min-h-12">
                <ItemStatusIcon status={task.status} />
                <span className="min-w-0 truncate">{task.title || "Untitled"}</span>
                <span className="shrink-0 text-muted-foreground">through its section</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <AddLink label="Link a task" find="Find a task" candidates={candidates} onPick={(task) => void change((store) => store.linkNote(note.id, task.id))} />
        <Button data-tap variant="ghost" size="sm" title="Make a task (T)" onClick={makeTask} className="text-muted-foreground">
          <SquarePen />
          Make a task
        </Button>
      </div>
    </section>
  );
}
