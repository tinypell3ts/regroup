import { isFinished, isOverdue, localToday, placeAt, type Item, type Project } from "@regroup/core";
import { ChevronRight, Diamond, Inbox, Trash2, X } from "lucide-react";
import { useState } from "react";
import { DatePicker } from "@/components/DatePicker";
import { Dependencies } from "@/components/Dependencies";
import { InlineText } from "@/components/InlineText";
import type { ItemFields } from "@/components/ItemRow";
import { ItemStatusIcon, ItemStatusMenu } from "@/components/ItemStatus";
import { LabelPicker } from "@/components/LabelPicker";
import { PriorityMenu } from "@/components/Priority";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import { SharedDoc } from "@/components/SharedDoc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DragSpace } from "@/components/TopBar";
import { change } from "@/lib/change";
import { useDoc } from "@/lib/doc";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = {
  itemId: string;
  /** Opens another item (a subtask, or a subtask's parent) in the panel. */
  onOpen: (id: string) => void;
  onClose: () => void;
};

// One item in full: where it is, its title and description, status,
// priority and labels, and its subtasks (one level: a subtask has none of
// its own).
export function ItemDetail({ itemId, onOpen, onClose }: Props) {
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

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        // Escape in a field undoes the typing, and in the description
        // leaves it; anywhere else it closes the panel.
        if (e.key !== "Escape" || e.target instanceof HTMLInputElement) return;
        if (e.target instanceof HTMLElement && e.target.isContentEditable) e.target.blur();
        else onClose();
      }}
    >
      <header data-tauri-drag-region className="flex h-[44px] shrink-0 items-center gap-1 border-b px-3 text-muted-foreground">
        <span className="truncate">{project?.title || "Inbox"}</span>
        {parent && (
          <>
            <ChevronRight aria-hidden className="size-3.5 shrink-0" />
            <button type="button" onClick={() => onOpen(parent.id)} className="truncate rounded px-1 hover:bg-muted hover:text-foreground">
              {parent.title || "Untitled"}
            </button>
          </>
        )}
        <DragSpace />
        {item && (
          <button
            type="button"
            data-tap
            aria-label="Delete task"
            title="Delete task"
            onClick={() => {
              // Back to the parent for a subtask, else the panel closes.
              if (item.parentItemId) onOpen(item.parentItemId);
              else onClose();
              void change((store) => store.remove("item", item.id));
            }}
            className="grid size-7 place-items-center rounded hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </button>
        )}
        <button type="button" data-tap aria-label="Close" onClick={onClose} className="grid size-7 place-items-center rounded hover:bg-muted hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>

      {item ? (
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
          <InlineText
            key={item.id}
            aria-label="Title"
            value={item.title}
            placeholder="Untitled"
            onSave={(title) => save(item.id, { title })}
            className="-mx-1.5 w-[calc(100%+0.75rem)] text-lg font-medium"
          />
          <Description itemId={item.id} />

          <dl className="grid grid-cols-[6rem_1fr] items-center gap-x-3 gap-y-2">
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
                  <DatePicker label="Start date" value={item.startDate} notAfter={item.dueDate} onChange={(start_date) => save(item.id, { start_date })} />
                </dd>
              </>
            )}
            <dt className="text-muted-foreground">{item.isMilestone ? "Date" : "Due"}</dt>
            <dd className="flex flex-wrap items-center gap-1">
              <DatePicker
                label={item.isMilestone ? "Key date" : "Due date"}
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
            <dt className="text-muted-foreground">Project</dt>
            <dd>
              <ProjectPicker item={item} projects={projects} />
            </dd>
            <dt className="text-muted-foreground">Labels</dt>
            <dd>
              <LabelPicker itemId={item.id} labels={labels} labelIds={labelIds} />
            </dd>
          </dl>

          <Dependencies item={item} onOpen={onOpen} />

          {!item.parentItemId && <Subtasks parent={item} subtasks={subtasks} onOpen={onOpen} onSave={save} />}
        </div>
      ) : (
        <p className="p-4 text-muted-foreground">This task has been deleted.</p>
      )}
    </div>
  );
}

const NO_PROJECT = "none";

// Moves the item, with its subtasks, to another project. A subtask shows
// its parent's project, and moves with its parent.
function ProjectPicker({ item, projects }: { item: Item; projects: readonly Project[] }) {
  const current = projects.find((p) => p.id === item.projectId);
  if (item.parentItemId) {
    return <span className="px-1.5 text-muted-foreground">{current?.title || "Inbox"}</span>;
  }
  return (
    <Select
      value={item.projectId ?? NO_PROJECT}
      onValueChange={(id) => void change((store) => store.moveToProject(item.id, id === NO_PROJECT ? null : id))}
    >
      <SelectTrigger data-tap size="sm" aria-label="Project" className="border-transparent bg-transparent px-1.5 dark:bg-transparent">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {projects.map((project) => (
          <SelectItem key={project.id} value={project.id}>
            <ProjectStatusIcon status={project.status} />
            {project.title || "Untitled project"}
          </SelectItem>
        ))}
        <SelectItem value={NO_PROJECT}>
          <Inbox />
          Inbox
        </SelectItem>
      </SelectContent>
    </Select>
  );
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
    <div className="-mt-3 min-h-12">
      {doc && <SharedDoc key={itemId} doc={doc} label="Description" placeholder="Add a description…" className="min-h-12" />}
    </div>
  );
}
