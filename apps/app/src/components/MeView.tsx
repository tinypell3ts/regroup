import { dueGroups, localToday, nameOf, type DueGroup, type Item } from "@regroup/core";
import { Diamond } from "lucide-react";
import { AddTask } from "@/components/AddTask";
import { Avatar } from "@/components/Avatar";
import { ItemStatusMenu } from "@/components/ItemStatus";
import { TopBar } from "@/components/TopBar";
import { useMe } from "@/lib/account";
import { change } from "@/lib/change";
import { formatDay } from "@/lib/day";
import { greetingAt } from "@/lib/greeting";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

const HEADINGS: Record<DueGroup, string> = { overdue: "Overdue", today: "Today", week: "This week", later: "Later" };

// Where the app opens: your photo, a greeting for the time of day, and
// every unfinished task in the space with a due date, overdue first, then
// soonest first. Tapping one opens it; Back comes back here. The round +
// (or C) adds one.
export function MeView({ onOpen }: { onOpen: (id: string) => void }) {
  const me = useMe();
  const today = localToday();
  const found = useStoreQuery(async (store) => {
    const [items, projects] = await Promise.all([store.items(), store.projects()]);
    return { items, projects };
  }, []);
  const items = found?.items ?? [];
  const projects = found?.projects ?? [];
  const live = new Set(items.map((item) => item.id));
  const titles = new Map(projects.map((project) => [project.id, project.title || "Untitled project"]));
  // Not a task whose project or parent is in the Bin.
  const shown = items.filter((item) => (item.projectId === null || titles.has(item.projectId)) && (item.parentItemId === null || live.has(item.parentItemId)));
  const groups = dueGroups(shown, today);
  const parents = new Map(items.map((item) => [item.id, item.title || "Untitled"]));
  const whereOf = (item: Item) => {
    const place = item.projectId === null ? "Inbox" : (titles.get(item.projectId) ?? "");
    return item.parentItemId ? `${place} › ${parents.get(item.parentItemId) ?? ""}` : place;
  };
  const greeting = greetingAt(new Date().getHours());

  return (
    <div className="flex flex-col">
      <TopBar>
        <h1 data-tauri-drag-region className="flex-1 self-stretch content-center px-1.5 font-medium">
          Me
        </h1>
      </TopBar>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-24">
        <div className="flex items-center gap-4">
          <Avatar person={me} id={me?.id ?? "me"} className="size-16 text-xl" />
          <h2 className="text-2xl font-semibold">{me ? `${greeting}, ${nameOf(me)}` : greeting}</h2>
        </div>
        {found && groups.length === 0 && <p className="text-muted-foreground">Nothing due. Tasks with a due date show here, soonest first.</p>}
        <div data-item-list className="flex flex-col gap-6">
          {groups.map(({ group, tasks }) => (
            <section key={group} aria-label={HEADINGS[group]} className="flex flex-col gap-1">
              <h3 className={cn("flex items-center gap-2 font-medium", group === "overdue" && "text-destructive")}>
                {HEADINGS[group]}
                <span className="font-normal text-muted-foreground">{tasks.length}</span>
              </h3>
              <ul className="flex flex-col">
                {tasks.map((task) => (
                  <li key={task.id} className="flex min-h-10 items-center gap-1.5 rounded-md px-2 hover:bg-muted/40 pointer-coarse:min-h-12">
                    <ItemStatusMenu status={task.status} onChange={(status) => void change((store) => store.edit("item", task.id, { status }))} />
                    <button
                      type="button"
                      data-item-title={task.id}
                      onClick={() => onOpen(task.id)}
                      className="flex min-w-0 flex-1 flex-col rounded px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <span className="truncate">{task.title || <span className="text-muted-foreground">Untitled</span>}</span>
                      <span className="truncate text-xs text-muted-foreground">{whereOf(task)}</span>
                    </button>
                    <span className={cn("flex shrink-0 items-center gap-1.5 text-muted-foreground", group === "overdue" && "text-destructive")}>
                      {task.isMilestone && <Diamond className="size-3.5 fill-current" />}
                      {formatDay(task.dueDate, today)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <AddTask projects={projects} />
    </div>
  );
}
