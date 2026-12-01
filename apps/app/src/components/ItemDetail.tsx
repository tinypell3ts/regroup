import { isFinished, isOverdue, localToday, placeAt, type Item, type Project } from "@regroup/core";
import { Diamond, Sun, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Comments } from "@/components/Comments";
import { DatePicker } from "@/components/DatePicker";
import { Dependencies } from "@/components/Dependencies";
import { FullPage, Gone } from "@/components/FullPage";
import { InlineText } from "@/components/InlineText";
import type { ItemFields } from "@/components/ItemRow";
import { ItemStatusIcon, ItemStatusMenu } from "@/components/ItemStatus";
import { LabelPicker } from "@/components/LabelPicker";
import { PriorityMenu } from "@/components/Priority";
import { ProjectPicker } from "@/components/ProjectPicker";
import { Reactions } from "@/components/Reactions";
import { SharedDoc } from "@/components/SharedDoc";
import { TaskNotes } from "@/components/TaskNotes";
import { change } from "@/lib/change";
import { useDoc } from "@/lib/doc";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";
import { projectName } from "@/lib/project-name";
import { AssigneePicker } from "@/components/Assignee";
import { usePeopleHere } from "@/lib/account";
import { onCommand } from "@/lib/commands";
import { setToday, usePickedToday } from "@/lib/today";

type Props = {
  itemId: string;
  /** Opens another item (a subtask, or a subtask's parent). */
  onOpen: (id: string) => void;
  /** Opens one of its notes. */
  onOpenNote: (id: string) => void;
  /** Goes back to a project (or Me, for a task in none). */
  onOpenProject: (id: string | null) => void;
  onClose: () => void;
};

// One item in full, filling the main area: where it is in the top bar,
// its title and description, its properties (status, priority, dates,
// project and labels) on the right, or under the title on a narrow
// screen, then its notes, what it waits on, its subtasks (one level: a
// subtask has none of its own) and comments.
export function ItemDetail({ itemId, onOpen, onOpenNote, onOpenProject, onClose }: Props) {
  const item = useStoreQuery((store) => store.item(itemId), [itemId]);
  const parent = useStoreQuery(async (store) => {
    const parentId = (await store.item(itemId))?.parentItemId;
    return parentId ? store.item(parentId) : undefined;
  }, [itemId]);
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  const subtasks = useStoreQuery((store) => store.subtasks(itemId), [itemId]) ?? [];
  const labels = useStoreQuery((store) => store.labels(), []) ?? [];
  const labelIds = useStoreQuery(async (store) => (await store.itemLabels()).get(itemId) ?? [], [itemId]) ?? [];

  const save = (id: string, fields: ItemFields) => void change((store) => store.edit("item", id, fields));
  const project = projects.find((p) => p.id === item?.projectId);

  const crumbs = [
    { label: project ? projectName(project) : "What's on", onClick: () => onOpenProject(project?.id ?? null) },
    ...(parent ? [{ label: parent.title || "Untitled", onClick: () => onOpen(parent.id) }] : []),
    { label: item ? item.title || "Untitled" : "Deleted task" },
  ];
  if (!item) return <Gone crumbs={crumbs}>This task has been deleted.</Gone>;

  return (
    <FullPage
      crumbs={crumbs}
      actions={
        <>
          <TodayToggle item={item} />
          <button
            type="button"
            data-tap
            aria-label="Delete task"
            title="Delete task"
            onClick={() => {
              // Back to the parent for a subtask, else to the list.
              if (item.parentItemId) onOpen(item.parentItemId);
              else onClose();
              void change((store) => store.remove("item", item.id));
            }}
            className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </button>
        </>
      }
      title={
        <InlineText
          key={item.id}
          aria-label="Title"
          value={item.title}
          placeholder="Untitled"
          onSave={(title) => save(item.id, { title })}
          className="-mx-1.5 w-[calc(100%+0.75rem)] text-2xl font-semibold pointer-coarse:min-h-12"
        />
      }
      properties={
        <>
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <ItemStatusMenu withLabel status={item.status} onChange={(status) => save(item.id, { status })} />
          </dd>
          <dt className="text-muted-foreground">Priority</dt>
          <dd>
            <PriorityMenu withLabel priority={item.priority} onChange={(priority) => save(item.id, { priority })} />
          </dd>
          {!item.isMilestone && (
            <>
              <dt className="text-muted-foreground">Start</dt>
              <dd>
                <DatePicker label="Start date" placeholder="Start date" value={item.startDate} notAfter={item.dueDate} onChange={(start_date) => save(item.id, { start_date })} />
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">{item.isMilestone ? "Date" : "Due"}</dt>
          <dd className="flex flex-wrap items-center gap-1">
            <DatePicker
              label={item.isMilestone ? "Key date" : "Due date"}
              placeholder={item.isMilestone ? "Key date" : "Due date"}
              value={item.dueDate}
              notBefore={item.isMilestone ? null : item.startDate}
              late={isOverdue(item.dueDate, isFinished(item.status), localToday())}
              onChange={(due_date) => save(item.id, { due_date })}
            />
            {/* A milestone is a single day: its date is the due date, and it has no start. */}
            <button
              type="button"
              data-tap
              aria-pressed={item.isMilestone}
              onClick={() => save(item.id, item.isMilestone ? { is_milestone: false } : { is_milestone: true, start_date: null })}
              className={cn("flex h-6 items-center gap-2 rounded px-1.5 hover:bg-muted", !item.isMilestone && "text-muted-foreground")}
            >
              <Diamond className={cn("size-4", item.isMilestone && "fill-current")} />
              Key date
            </button>
          </dd>
          {/* A step belongs to its task's person. */}
          {!item.parentItemId && <WhosDoingIt item={item} onSave={(assignee_id) => save(item.id, { assignee_id })} />}
          <dt className="text-muted-foreground">{project?.kind === "area" ? "Area" : "Project"}</dt>
          <dd>
            <ItemProject item={item} projects={projects} />
          </dd>
          <dt className="text-muted-foreground">Labels</dt>
          <dd>
            <LabelPicker itemId={item.id} labels={labels} labelIds={labelIds} />
          </dd>
        </>
      }
    >
      <Description itemId={item.id} />
      <Reactions ownerType="item" ownerId={item.id} />

      <TaskNotes item={item} onOpenNote={onOpenNote} />

      <Dependencies item={item} onOpen={onOpen} />

      {!item.parentItemId && <Subtasks parent={item} subtasks={subtasks} onOpen={onOpen} onSave={save} />}

      <Comments ownerType="item" ownerId={item.id} />
    </FullPage>
  );
}

// Do today, or Not today: the sun in the task's top bar, and D.
function TodayToggle({ item }: { item: Item }) {
  const picked = usePickedToday().has(item.id);
  const { members } = usePeopleHere();
  useEffect(() => onCommand("do-today", () => void setToday(item, !picked, members)), [item, picked, members]);
  const label = picked ? "Not today" : "Do today";
  return (
    <button
      type="button"
      data-tap
      aria-pressed={picked}
      aria-label={label}
      title={`${label} (D)`}
      onClick={() => void setToday(item, !picked, members)}
      className={cn("grid size-7 place-items-center rounded hover:bg-muted", picked ? "text-[var(--warning)]" : "text-muted-foreground hover:text-foreground")}
    >
      <Sun className="size-4" />
    </button>
  );
}

// Who's doing it, in a shared space only.
function WhosDoingIt({ item, onSave }: { item: Item; onSave: (assigneeId: string | null) => void }) {
  const { shared } = usePeopleHere();
  if (!shared) return null;
  return (
    <>
      <dt className="text-muted-foreground">Who's doing it</dt>
      <dd>
        <AssigneePicker answersGiveTo value={item.assigneeId} onChange={onSave} />
      </dd>
    </>
  );
}

// A subtask shows its parent's project, and moves with its parent.
function ItemProject({ item, projects }: { item: Item; projects: readonly Project[] }) {
  if (item.parentItemId) {
    return <span className="px-1.5 text-muted-foreground">{projectName(projects.find((p) => p.id === item.projectId))}</span>;
  }
  // The item moves with its subtasks.
  return <ProjectPicker value={item.projectId} projects={projects} onChange={(id) => void change((store) => store.moveToProject(item.id, id))} />;
}

type SubtasksProps = {
  parent: Item;
  subtasks: readonly Item[];
  onOpen: (id: string) => void;
  onSave: (id: string, fields: ItemFields) => void;
};

function Subtasks({ parent, subtasks, onOpen, onSave }: SubtasksProps) {
  const [title, setTitle] = useState("");
  const done = subtasks.filter((s) => isFinished(s.status)).length;

  async function add() {
    const text = title.trim();
    if (!text) return;
    setTitle("");
    await change(async (store) => {
      const placement = placeAt(subtasks, subtasks.length);
      await store.createSubtask(parent.id, { title: text, status: "todo", sort_key: placement.key });
      for (const row of placement.rekey) await store.edit("item", row.id, { sort_key: row.key });
    });
  }

  return (
    <section aria-label="Steps" className="flex flex-col gap-1">
      <h3 className="flex items-center gap-2 font-medium">
        Steps
        {subtasks.length > 0 && (
          <span className="font-normal text-muted-foreground">
            {done}/{subtasks.length}
          </span>
        )}
      </h3>
      <ul className="flex flex-col">
        {subtasks.map((subtask) => (
          <li key={subtask.id} className="flex h-9 items-center gap-1.5 rounded-md px-1 hover:bg-muted/40">
            <ItemStatusMenu status={subtask.status} onChange={(status) => onSave(subtask.id, { status })} />
            <button type="button" onClick={() => onOpen(subtask.id)} className="h-full min-w-0 flex-1 truncate rounded px-1.5 text-left">
              {subtask.title || <span className="text-muted-foreground">Untitled</span>}
            </button>
          </li>
        ))}
        <li className="flex h-9 items-center gap-1.5 px-1">
          <ItemStatusIcon status="todo" className="mx-1 text-muted-foreground" />
          <input
            aria-label="New step"
            placeholder="Add a step"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
              if (e.key === "Escape") setTitle("");
            }}
            className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 outline-none focus:bg-muted"
          />
        </li>
      </ul>
    </section>
  );
}

// What the task is about, in as many words as it needs: written like a
// note's, so two people writing at once both keep theirs.
function Description({ itemId }: { itemId: string }) {
  const doc = useDoc(itemId);
  return (
    <div className="-mt-2 min-h-12">
      {doc && <SharedDoc key={itemId} doc={doc} label="Description" placeholder="Add a description…" className="min-h-12" />}
    </div>
  );
}
