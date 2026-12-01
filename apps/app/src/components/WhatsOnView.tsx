import { addDays, leftoverDayName, localToday, nameOf, whatsOn, type Item, type ItemStatus, type Who, isFinished } from "@regroup/core";
import { useEffect, useState } from "react";
import { Check, Diamond, Sun, SunDim } from "lucide-react";
import { AddTask } from "@/components/AddTask";
import { ChooseForToday } from "@/components/ChooseForToday";
import { AssigneeMark } from "@/components/Assignee";
import { Avatar } from "@/components/Avatar";
import { ItemStatusMenu } from "@/components/ItemStatus";
import { TopBar } from "@/components/TopBar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Segments } from "@/components/Segments";
import { useMe, usePeopleHere } from "@/lib/account";
import { usePhoto } from "@/lib/people";
import { change } from "@/lib/change";
import { onCommand } from "@/lib/commands";
import { formatRowDay } from "@/lib/day";
import { greetingAt } from "@/lib/greeting";
import { projectName } from "@/lib/project-name";
import { useSwipe } from "@/lib/swipe";
import { setToday } from "@/lib/today";
import { useStoreQuery } from "@/lib/use-store-query";
import { markStartup, readyToShow, reportFullyDrawn } from "@/lib/startup";
import { loadTheRestSoon } from "@/lib/later";
import { cn } from "@/lib/utils";

// How long "Done · Undo" stays.
const UNDO_MS = 5000;

// How far back picks are read: far enough for leftovers after a long weekend away.
const PICKS_DAYS = 30;

const WHO_KEY = "regroup.whatsOnWho";

// Everyone's day or just yours, remembered on this device.
function savedWho(): Who {
  try {
    return localStorage.getItem(WHO_KEY) === "me" ? "me" : "everyone";
  } catch {
    return "everyone";
  }
}

// Where the app opens: your photo, a greeting for the time of day, then
// Today (what's overdue or due today, then what's been picked for today)
// and Coming up (due this week, then later). In a shared space, everyone's
// or just yours. Tapping a task opens it; Back comes back here. The round
// + (or C) adds one. A task done here, swiped or from its status, can be
// undone for a few seconds.
export function WhatsOnView({ onOpen }: { onOpen: (id: string) => void }) {
  const me = useMe();
  const today = localToday();
  const { members, meId, shared } = usePeopleHere();
  const [who, setWho] = useState<Who>(savedWho);
  const choose = (next: Who) => {
    setWho(next);
    try {
      localStorage.setItem(WHO_KEY, next);
    } catch {
      // Storage can be unavailable; the choice just isn't remembered.
    }
  };
  const found = useStoreQuery(async (store) => {
    const [items, projects, picks] = await Promise.all([store.items(), store.projects(), store.picks(addDays(today, -PICKS_DAYS))]);
    return { items, projects, picks };
  }, [today]);
  // Opening is done once your name, photo and tasks are drawn.
  const myPhoto = usePhoto(me);
  const ready = found !== undefined && me !== undefined && myPhoto.looked;
  useEffect(() => {
    if (found) markStartup("tasks read");
  }, [found]);
  useEffect(() => {
    if (!ready) return;
    readyToShow();
    requestAnimationFrame(reportFullyDrawn);
    loadTheRestSoon();
  }, [ready]);
  const items = found?.items ?? [];
  const projects = found?.projects ?? [];
  const live = new Set(items.map((item) => item.id));
  const names = new Map(projects.map((project) => [project.id, projectName(project)]));
  // Not a task whose project or parent is in the Bin.
  const shown = items.filter((item) => (item.projectId === null || names.has(item.projectId)) && (item.parentItemId === null || live.has(item.parentItemId)));
  const page = whatsOn(shown, found?.picks ?? [], { today, meId, members, who });
  const parents = new Map(items.map((item) => [item.id, item.title || "Untitled"]));
  const whereOf = (item: Item) => {
    const place = item.projectId === null ? "" : (names.get(item.projectId) ?? "");
    return item.parentItemId ? `${place} › ${parents.get(item.parentItemId) ?? ""}` : place;
  };
  const greeting = greetingAt(new Date().getHours());
  // The task last done here, for a few seconds, so a slip can be undone.
  const [undoing, setUndoing] = useState<{ id: string; title: string; was: string | null }>();
  useEffect(() => {
    if (!undoing) return;
    const gone = setTimeout(() => setUndoing(undefined), UNDO_MS);
    return () => clearTimeout(gone);
  }, [undoing]);
  const setStatus = (task: Item, status: ItemStatus) => {
    void change((store) => store.edit("item", task.id, { status }));
    if (status === "done" && !isFinished(task.status)) setUndoing({ id: task.id, title: task.title || "Untitled", was: task.status });
  };
  // Swiping left picks a task coming up for today, or takes a picked one off.
  const row = (task: Item, late = false, left?: "pick" | "unpick") => (
    <TaskRow
      key={task.id}
      task={task}
      where={whereOf(task)}
      today={today}
      late={late}
      left={left}
      onLeft={() => void setToday(task, left === "pick", members)}
      onOpen={onOpen}
      onStatus={(status) => setStatus(task, status)}
    />
  );
  const coming = page.thisWeek.length + page.later.length;
  // Choose for today, and whether it was opened to choose among leftovers.
  const [choosing, setChoosing] = useState<"all" | "leftovers">();
  useEffect(() => onCommand("choose-today", () => setChoosing("all")), []);
  const leftovers = page.leftovers;
  const keepAll = () => {
    if (!leftovers) return;
    void change(async (store) => {
      for (const task of leftovers.tasks) await store.pick(task.id, today, false);
    });
  };

  return (
    <Tabs value={who} onValueChange={(value) => choose(value === "me" ? "me" : "everyone")} className="gap-0">
      <TopBar>
        <h1 data-tauri-drag-region className="flex-1 self-stretch content-center px-1.5 font-medium">
          What's on
        </h1>
        {shared && (
          <Segments
            label="Whose day"
            options={[
              { value: "everyone", label: "Everyone" },
              { value: "me", label: "Just me" },
            ]}
          />
        )}
      </TopBar>
      <TabsContent value={who} className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-24 text-base">
        {/* Drawn once you're known, so the greeting never shows without your name. */}
        <div className={cn("flex items-center gap-4", !me && "invisible")}>
          <Avatar person={me} id={me?.id ?? "me"} className="size-16 text-xl" />
          <h2 className="text-2xl font-semibold">{me ? `${greeting}, ${nameOf(me)}` : greeting}</h2>
        </div>
        {leftovers && (
          <div className="flex items-center gap-3 rounded-lg bg-muted/60 py-1.5 pr-1.5 pl-3">
            <span className="flex-1">
              {leftovers.tasks.length} from {leftoverDayName(leftovers.day, today)}
            </span>
            <Button data-tap variant="ghost" size="sm" onClick={keepAll}>
              Keep all
            </Button>
            <Button data-tap variant="ghost" size="sm" onClick={() => setChoosing("leftovers")}>
              Choose
            </Button>
          </div>
        )}
        {found && page.today.length === 0 && coming === 0 && (
          <p className="text-muted-foreground">Nothing on today. What's due soon, and what you choose to do today, shows here.</p>
        )}
        <div data-item-list className="flex flex-col gap-6">
          {page.today.length > 0 && (
            <Section heading="Today" count={page.today.length}>
              {page.today.map(({ task, why }) => row(task, why === "overdue", why === "picked" ? "unpick" : undefined))}
            </Section>
          )}
          <Button data-tap variant="outline" className="self-start" onClick={() => setChoosing("all")}>
            <Sun />
            Choose for today
          </Button>
          {coming > 0 && (
            <div className="flex flex-col gap-3">
              <h3 className="font-medium">Coming up</h3>
              {page.thisWeek.length > 0 && <Section heading="This week" count={page.thisWeek.length} quiet>{page.thisWeek.map((task) => row(task, false, "pick"))}</Section>}
              {page.later.length > 0 && <Section heading="Later" count={page.later.length} quiet>{page.later.map((task) => row(task, false, "pick"))}</Section>}
            </div>
          )}
        </div>
      </TabsContent>
      <AddTask projects={projects} />
      <ChooseForToday
        open={choosing !== undefined}
        onClose={() => setChoosing(undefined)}
        tasks={shown}
        projects={projects}
        picks={found?.picks ?? []}
        today={today}
        leftovers={choosing === "leftovers" ? leftovers : undefined}
      />
      {undoing && (
        <div
          role="status"
          className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-4 right-24 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-lg border bg-popover py-2 pr-2 pl-3 text-popover-foreground shadow-lg"
        >
          <span className="min-w-0 flex-1 truncate">
            Done · <span className="text-muted-foreground">{undoing.title}</span>
          </span>
          <Button
            data-tap
            variant="ghost"
            size="sm"
            onClick={() => {
              const { id, was } = undoing;
              setUndoing(undefined);
              void change((store) => store.edit("item", id, { status: was }));
            }}
          >
            Undo
          </Button>
        </div>
      )}
    </Tabs>
  );
}

// A heading, its count and its tasks; quiet for the parts of Coming up.
function Section({ heading, count, quiet, children }: { heading: string; count: number; quiet?: boolean; children: React.ReactNode }) {
  return (
    <section aria-label={heading} className="flex flex-col gap-1">
      <h4 className={cn("flex items-center gap-2", quiet ? "text-sm text-muted-foreground" : "font-medium")}>
        {heading}
        <span className="font-normal text-muted-foreground">{count}</span>
      </h4>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

type RowProps = {
  task: Item;
  where: string;
  today: string;
  late: boolean;
  /** What swiping left does, if anything. */
  left: "pick" | "unpick" | undefined;
  onLeft: () => void;
  onOpen: (id: string) => void;
  onStatus: (status: ItemStatus) => void;
};

// One task: its status, title and place, and its day if it has one and
// it isn't today, red when it's late. Swiped right with a finger, it's done; swiped left, it's
// picked for today, or taken off.
function TaskRow({ task, where, today, late, left, onLeft, onOpen, onStatus }: RowProps) {
  const { dx, handlers } = useSwipe(() => onStatus("done"), left ? onLeft : undefined);
  return (
    <li {...handlers} className="relative touch-pan-y overflow-hidden rounded-md">
      {dx > 0 && (
        <div aria-hidden className="absolute inset-y-0 left-0 flex items-center bg-[var(--success)] px-4 text-background" style={{ width: dx }}>
          <Check className="size-5 shrink-0" />
        </div>
      )}
      {dx < 0 && (
        <div aria-hidden className="absolute inset-y-0 right-0 flex items-center justify-end bg-[var(--warning)] px-4 text-background" style={{ width: -dx }}>
          {left === "unpick" ? <SunDim className="size-5 shrink-0" /> : <Sun className="size-5 shrink-0" />}
        </div>
      )}
      <div
        className={cn("flex min-h-10 items-center gap-1.5 px-2 hover:bg-muted/40 pointer-coarse:min-h-12", dx === 0 && "transition-transform")}
        style={{ transform: `translateX(${dx}px)` }}
      >
        <ItemStatusMenu status={task.status} onChange={onStatus} />
        <button
          type="button"
          data-item-title={task.id}
          onClick={() => onOpen(task.id)}
          className="flex min-w-0 flex-1 flex-col rounded px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="truncate">{task.title || <span className="text-muted-foreground">Untitled</span>}</span>
          <span className="truncate text-xs text-muted-foreground">{where}</span>
        </button>
        {/* Not for a task due today, which is under Today already. */}
        {task.dueDate && task.dueDate !== today && (
          <span className={cn("flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground", late && "text-destructive")}>
            {task.isMilestone && <Diamond className="size-3 fill-current" />}
            {formatRowDay(task.dueDate, today)}
          </span>
        )}
        <AssigneeMark item={task} />
      </div>
    </li>
  );
}
