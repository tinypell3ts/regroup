import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { inLoops, isBlocked, moveTo, placeAt, shownItemStatus, type Item, type ItemStatus } from "@regroup/core";
import { ChevronRight, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ItemMenu } from "@/components/ItemMenu";
import { isTouchOnly } from "@/lib/pointer";
import { cn } from "@/lib/utils";
import { ItemRow, type ItemFields } from "@/components/ItemRow";
import { ItemStatusIcon, isItemStatus, itemStatuses } from "@/components/ItemStatus";
import { applyPlacement, change } from "@/lib/change";
import { onCommand } from "@/lib/commands";
import { useStoreQuery } from "@/lib/use-store-query";
import { usePickedToday } from "@/lib/today";

// Linear's order: what's moving first, what's finished last.
const GROUPS: readonly ItemStatus[] = ["in_progress", "todo", "backlog", "done"];
const GROUP_ID = "group:";

// Items without a status (the spike's, say) sit with the backlog.
const groupOf = (item: Item): ItemStatus => shownItemStatus(item.status) ?? "backlog";

// After a keyboard move re-renders the list, focus goes back to the item moved.
let refocus: string | undefined;

type Props = {
  projectId: string;
  /** The item open, if any. */
  openId: string | undefined;
  onOpen: (id: string) => void;
};

/** A project's items, grouped by status. */
// How little a held finger can move and still count as held still, not dragged.
const HELD_STILL_PX = 8;

const DONE_KEY = "regroup.doneFolded";

function savedDoneFolded(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) !== "shown";
  } catch {
    return true;
  }
}

export function ItemList({ projectId, openId, onOpen }: Props) {
  const items = useStoreQuery((store) => store.projectItems(projectId), [projectId]) ?? [];
  const labels = useStoreQuery((store) => store.labels(), []) ?? [];
  const itemLabels = useStoreQuery((store) => store.itemLabels(), []) ?? new Map<string, string[]>();
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  const picked = usePickedToday();
  const subtaskCounts = useStoreQuery((store) => store.subtaskCounts(), []) ?? new Map<string, { done: number; total: number }>();
  const fresh = useStoreQuery(async (store) => store.unseen("item", (await store.projectItems(projectId)).map((i) => i.id)), [projectId]) ?? new Set<string>();
  // Which items wait on something unfinished, and which are caught in a loop of links.
  const waiting =
    useStoreQuery(async (store) => {
      const [tasks, links] = await Promise.all([store.itemTasks(), store.itemDependencies()]);
      return { blocked: new Set([...tasks.keys()].filter((id) => isBlocked(id, tasks, links))), looped: inLoops(links) };
    }, []) ?? { blocked: new Set<string>(), looped: new Set<string>() };
  const [adding, setAdding] = useState<ItemStatus>();
  // C, or New item in the command menu, adds to Todo, focusing the field
  // even if it's open already (a new key mounts it afresh).
  const [asked, setAsked] = useState(0);
  useEffect(
    () =>
      onCommand("new-item", () => {
        setAdding("todo");
        setAsked((n) => n + 1);
      }),
    [],
  );
  // Done is folded away until asked for, remembered on this device.
  const [doneFolded, setDoneFolded] = useState(savedDoneFolded);
  const foldDone = (folded: boolean) => {
    setDoneFolded(folded);
    try {
      localStorage.setItem(DONE_KEY, folded ? "folded" : "shown");
    } catch {
      // Storage can be unavailable; it's just not remembered.
    }
  };
  // The task whose menu a press and hold opened, and where.
  const [menuAt, setMenuAt] = useState<{ id: string; x: number; y: number }>();
  // A short drag with the mouse, or a press and hold on a touch screen, so clicks, typing and scrolling still work.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );

  const inGroup = (status: ItemStatus) => items.filter((item) => groupOf(item) === status);
  const labelsOf = (id: string) => (itemLabels.get(id) ?? []).flatMap((l) => labels.filter((label) => label.id === l));
  const save = (id: string, fields: ItemFields) => void change((store) => store.edit("item", id, fields));
  // Empty groups are hidden, but Todo is always there to add to.
  const shown = GROUPS.filter((status) => status === "todo" || status === adding || inGroup(status).length > 0);

  async function add(status: ItemStatus, title: string) {
    await change((store) => store.addTask(projectId, status, { title }));
  }

  // Moves an item to `index` in a group: its order within the group, and its status if the group is another.
  async function moveInto(item: Item, status: ItemStatus, index: number) {
    const group = inGroup(status);
    await change(async (store) => {
      if (groupOf(item) !== status) {
        await store.edit("item", item.id, { status });
        await applyPlacement(store, "item", item.id, placeAt(group, Math.min(index, group.length)));
      } else {
        await applyPlacement(store, "item", item.id, moveTo(group, item.id, index));
      }
    });
  }

  function onDragEnd({ active, over, delta, activatorEvent }: DragEndEvent) {
    // A press and hold let go without moving opens the task's menu.
    if (isTouchOnly && Math.hypot(delta.x, delta.y) < HELD_STILL_PX) {
      const touch = "touches" in activatorEvent && activatorEvent.touches instanceof TouchList ? activatorEvent.touches[0] : undefined;
      if (touch) setMenuAt({ id: String(active.id), x: touch.clientX, y: touch.clientY });
      return;
    }
    const item = items.find((i) => i.id === active.id);
    if (!item || !over || active.id === over.id) return;
    const overId = String(over.id);
    if (overId.startsWith(GROUP_ID)) {
      const status = overId.slice(GROUP_ID.length);
      if (isItemStatus(status)) void moveInto(item, status, inGroup(status).filter((i) => i.id !== item.id).length);
      return;
    }
    const target = items.find((i) => i.id === overId);
    if (!target) return;
    const status = groupOf(target);
    void moveInto(item, status, inGroup(status).findIndex((i) => i.id === target.id));
  }

  function nudge(item: Item, by: -1 | 1) {
    const group = inGroup(groupOf(item));
    const index = group.findIndex((i) => i.id === item.id) + by;
    if (index < 0 || index >= group.length) return;
    refocus = item.id;
    void moveInto(item, groupOf(item), index);
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <div data-item-list className="flex flex-col">
        {shown.map((status) => (
          <Group
            key={status}
            status={status}
            count={inGroup(status).length}
            onAdd={() => {
              if (status === "done") foldDone(false);
              setAdding(status);
            }}
            {...(status === "done" ? { folded: doneFolded, onFold: () => foldDone(!doneFolded) } : {})}
          >
            <SortableContext items={inGroup(status).map((i) => i.id)} strategy={verticalListSortingStrategy}>
              {inGroup(status).map((item) => (
                <SortableRow key={item.id} item={item} onNudge={(by) => nudge(item, by)}>
                  <ItemMenu
                    item={item}
                    projects={projects}
                    labels={labels}
                    labelIds={itemLabels.get(item.id) ?? []}
                    today={picked.has(item.id)}
                    onOpen={() => onOpen(item.id)}
                    openAt={menuAt?.id === item.id ? menuAt : undefined}
                    onClosed={() => setMenuAt(undefined)}
                  >
                    <ItemRow
                      item={item}
                      labels={labelsOf(item.id)}
                      subtasks={subtaskCounts.get(item.id)}
                      fresh={fresh.has(item.id)}
                      today={picked.has(item.id)}
                      blocked={waiting.looped.has(item.id) ? "loop" : waiting.blocked.has(item.id) ? "blocked" : undefined}
                      open={item.id === openId}
                      onSave={(fields) => save(item.id, fields)}
                      onOpen={() => onOpen(item.id)}
                    />
                  </ItemMenu>
                </SortableRow>
              ))}
            </SortableContext>
            {adding === status && (
              <AddItem key={asked} status={status} onAdd={(title) => void add(status, title)} onClose={() => setAdding(undefined)} />
            )}
          </Group>
        ))}
      </div>
    </DndContext>
  );
}

type GroupProps = {
  status: ItemStatus;
  count: number;
  onAdd: () => void;
  /** Folded away, showing only its heading: Done, until it's asked for. */
  folded?: boolean;
  onFold?: () => void;
  children: React.ReactNode;
};

// A status's heading (icon, name, how many, +) and its items. Dropping an item here moves it to the end.
function Group({ status, count, onAdd, folded, onFold, children }: GroupProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `${GROUP_ID}${status}` });
  const label = (
    <>
      <ItemStatusIcon status={status} />
      <span className="font-medium">{itemStatuses[status].label}</span>
      <span className="text-muted-foreground">{count}</span>
    </>
  );
  return (
    <section ref={setNodeRef} aria-label={itemStatuses[status].label} className={isOver ? "bg-muted/30" : undefined}>
      <h3 className="flex h-9 items-center gap-2 rounded-md bg-muted/50 px-3 text-sm">
        {onFold ? (
          <button type="button" data-tap aria-expanded={!folded} onClick={onFold} className="-ml-1.5 flex h-full items-center gap-2 rounded px-1.5 hover:bg-muted">
            {label}
            <ChevronRight className={cn("size-3.5 text-muted-foreground transition-transform", !folded && "rotate-90")} />
          </button>
        ) : (
          label
        )}
        <button
          type="button"
          data-tap
          aria-label={`Add a task to ${itemStatuses[status].label}`}
          onClick={onAdd}
          className="ml-auto grid size-6 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Plus className="size-4" />
        </button>
      </h3>
      {!folded && <ul className="flex flex-col py-1">{children}</ul>}
    </section>
  );
}

type RowProps = { item: Item; onNudge: (by: -1 | 1) => void; children: React.ReactNode };

// An item that can be dragged, or moved with ⌥↑ and ⌥↓ while its title has focus.
function SortableRow({ item, onNudge, children }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const row = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (refocus !== item.id) return;
    refocus = undefined;
    row.current?.querySelector<HTMLElement>("[data-item-title]")?.focus();
  }, [item.sortKey, item.id]);

  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        row.current = node;
      }}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10 rounded-md bg-muted opacity-90" : undefined}
      {...attributes}
      {...listeners}
      // The row itself isn't a button: its controls are.
      role={undefined}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        onNudge(e.key === "ArrowUp" ? -1 : 1);
      }}
    >
      {children}
    </li>
  );
}

type AddProps = { status: ItemStatus; onAdd: (title: string) => void; onClose: () => void };

// A field at the end of a group: Enter adds the item and stays open for the next; Escape or leaving it empty closes it.
function AddItem({ status, onAdd, onClose }: AddProps) {
  const [title, setTitle] = useState("");
  return (
    <li className="flex h-10 items-center gap-1.5 px-2">
      <span className="size-6" />
      <ItemStatusIcon status={status} className="mx-1" />
      <input
        autoFocus
        aria-label={`New ${itemStatuses[status].label} task`}
        placeholder="Task title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => {
          if (title.trim()) onAdd(title.trim());
          onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setTitle("");
            onClose();
          }
          if (e.key === "Enter" && title.trim()) {
            onAdd(title.trim());
            setTitle("");
          }
        }}
        className="min-w-0 flex-1 rounded-md bg-muted px-1.5 py-1 outline-none"
      />
    </li>
  );
}

