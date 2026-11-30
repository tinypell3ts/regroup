import { isFinished, taskOf, type Item, type Task } from "@regroup/core";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { Timeline, type TimelineRow } from "@/components/Timeline";
import { change } from "@/lib/change";
import { useStoreQuery } from "@/lib/use-store-query";

type Props = { projectId: string; openId: string | undefined; onOpen: (id: string) => void };

// A project's tasks on a timeline.
export function ProjectTimeline({ projectId, openId, onOpen }: Props) {
  const items = useStoreQuery((store) => store.projectItems(projectId), [projectId]) ?? [];
  const links = useStoreQuery((store) => store.itemDependencies(), []) ?? [];
  const allTasks = useStoreQuery((store) => store.itemTasks(), []) ?? new Map<string, Task>();
  return (
    <Timeline
      rows={items.map(rowOf)}
      links={links}
      allTasks={allTasks}
      words={{ one: "task", many: "tasks" }}
      openId={openId}
      onOpen={onOpen}
      onDates={(id, dates) => void change((store) => store.edit("item", id, { start_date: dates.startDate, due_date: dates.dueDate }))}
      onMoves={(moves) =>
        void change(async (store) => {
          for (const move of moves) await store.edit("item", move.id, { start_date: move.startDate, due_date: move.dueDate });
        })
      }
      resetKey={projectId}
    />
  );
}

function rowOf(item: Item): TimelineRow {
  return {
    id: item.id,
    title: item.title || "Untitled",
    task: taskOf(item),
    tone: item.status === "in_progress" ? "doing" : isFinished(item.status) ? "done" : "not-started",
    icon: <ItemStatusIcon status={item.status} />,
  };
}
