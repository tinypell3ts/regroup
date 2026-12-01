import { dueGroups, localToday, nameOf, type DueGroup, type Item, type ItemStatus } from "@regroup/core";
import { Check, Diamond } from "lucide-react";
import { AddTask } from "@/components/AddTask";
import { Avatar } from "@/components/Avatar";
import { ItemStatusMenu } from "@/components/ItemStatus";
import { TopBar } from "@/components/TopBar";
import { useMe } from "@/lib/account";
import { change } from "@/lib/change";
import { formatDay } from "@/lib/day";
import { greetingAt } from "@/lib/greeting";
import { useSwipe } from "@/lib/swipe";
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
                  <DueRow key={task.id} task={task} where={whereOf(task)} today={today} overdue={group === "overdue"} onOpen={onOpen} />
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

type RowProps = { task: Item & { dueDate: string }; where: string; today: string; overdue: boolean; onOpen: (id: string) => void };

const setStatus = (id: string, status: ItemStatus) => void change((store) => store.edit("item", id, { status }));

// One due task: its status, title and place, and its day. Swiped right
// with a finger, it's done.
function DueRow({ task, where, today, overdue, onOpen }: RowProps) {
  const { dx, handlers } = useSwipe(() => setStatus(task.id, "done"));
  return (
    <li {...handlers} className="relative touch-pan-y overflow-hidden rounded-md">
      {dx > 0 && (
        <div aria-hidden className="absolute inset-y-0 left-0 flex items-center bg-[var(--success)] px-4 text-background" style={{ width: dx }}>
          <Check className="size-5 shrink-0" />
        </div>
      )}
      <div
        className={cn("flex min-h-10 items-center gap-1.5 px-2 hover:bg-muted/40 pointer-coarse:min-h-12", dx === 0 && "transition-transform")}
        style={{ transform: `translateX(${dx}px)` }}
      >
        <ItemStatusMenu status={task.status} onChange={(status) => setStatus(task.id, status)} />
        <button
          type="button"
          data-item-title={task.id}
          onClick={() => onOpen(task.id)}
          className="flex min-w-0 flex-1 flex-col rounded px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="truncate">{task.title || <span className="text-muted-foreground">Untitled</span>}</span>
          <span className="truncate text-xs text-muted-foreground">{where}</span>
        </button>
        <span className={cn("flex shrink-0 items-center gap-1.5 text-muted-foreground", overdue && "text-destructive")}>
          {task.isMilestone && <Diamond className="size-3.5 fill-current" />}
          {formatDay(task.dueDate, today)}
        </span>
      </div>
    </li>
  );
}
