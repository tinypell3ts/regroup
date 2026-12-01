import { isFinished, type Item } from "@regroup/core";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { WaitingOn } from "@/components/WaitingOn";
import { useStoreQuery } from "@/lib/use-store-query";
import { projectName } from "@/lib/project-name";

type Props = { item: Item; onOpen: (id: string) => void };

// What a task is waiting on, and what it's holding up, among every task in
// the space; one in another project says which.
export function Dependencies({ item, onOpen }: Props) {
  const links = useStoreQuery((store) => store.itemDependencies(), []) ?? [];
  const tasks = useStoreQuery((store) => store.itemTasks(), []);
  const items = useStoreQuery((store) => store.items(), []) ?? [];
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  const projectTitle = new Map(projects.map((p) => [p.id, projectName(p)]));
  // Where a task is, when it isn't in this one's project.
  const place = (other: Item) =>
    other.projectId === item.projectId || other.projectId === null ? undefined : projectTitle.get(other.projectId);
  const things = items.map((other) => ({
    id: other.id,
    title: other.title || "Untitled",
    icon: <ItemStatusIcon status={other.status} />,
    finished: isFinished(other.status),
    place: place(other),
  }));
  return <WaitingOn id={item.id} kind="item" things={things} links={links} tasks={tasks} words={{ one: "task", many: "tasks" }} onOpen={onOpen} />;
}
