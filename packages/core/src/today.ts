import { assigneeOf, sharesTasks } from "./assignee";
import { addDays, daysBetween } from "./dates";
import { WEEK_DAYS, dueGroupOf } from "./due";
import type { Member } from "./spaces";
import { isFinished, type TodayPick } from "./store";

// What's on: one Today of what has to happen today (overdue, or due
// today: firm, gone only when done or moved) and what someone picked to do
// today (soft: a choice, never late), then what's due later. Picks left
// unfinished wait, the next day, under "from yesterday", to be kept or let
// go; older ones drop off once there's a newer day of picks.

type Task = {
  id: string;
  title: string | null;
  status: string | null;
  dueDate: string | null;
  assigneeId: string | null;
  projectId: string | null;
  parentItemId: string | null;
  sortKey: string | null;
};

type Someone = Pick<Member, "id">;

/** Everyone's day, or just yours (yours and nobody's tasks, and your picks). Only a shared space tells them apart. */
export type Who = "everyone" | "me";

export type Seen = { today: string; meId: string | undefined; members: readonly Someone[]; who: Who };

export type TodayEntry<T> = { task: T; why: "overdue" | "due" | "picked"; by: string[] };

export type WhatsOn<T> = {
  today: TodayEntry<T>[];
  /** Your unfinished picks from the last day you picked before today. */
  leftovers: Leftovers<T> | undefined;
  thisWeek: T[];
  later: T[];
};

export type Leftovers<T> = { day: string; tasks: T[]; picks: TodayPick[] };

const byDue = <T extends Task>(a: T, b: T) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || (a.title ?? "").localeCompare(b.title ?? "");

/** Whether picking this task makes it yours: in a shared space, when it's nobody's. */
export function claimsOnPick(task: Pick<Task, "assigneeId">, members: readonly Someone[]): boolean {
  return sharesTasks(members) && assigneeOf(task, members) === null;
}

/** Your unfinished picks from the last day before today you picked anything, not picked again today. */
export function leftoversOf<T extends Task>(tasks: readonly T[], picks: readonly TodayPick[], today: string, meId: string | undefined): Leftovers<T> | undefined {
  const mine = picks.filter((pick) => pick.by === meId);
  const day = mine.reduce<string | undefined>((latest, pick) => (pick.day < today && (latest === undefined || pick.day > latest) ? pick.day : latest), undefined);
  if (day === undefined) return undefined;
  const again = new Set(mine.filter((pick) => pick.day === today).map((pick) => pick.itemId));
  const live = new Map(tasks.filter((task) => !isFinished(task.status)).map((task) => [task.id, task]));
  const left = mine.filter((pick) => pick.day === day && !again.has(pick.itemId) && live.has(pick.itemId));
  const seen = new Set<string>();
  const unique = left.filter((pick) => !seen.has(pick.itemId) && seen.add(pick.itemId));
  if (unique.length === 0) return undefined;
  return { day, tasks: unique.flatMap((pick) => live.get(pick.itemId) ?? []), picks: left };
}

/** The What's on page: Today, what's left from before, and what's coming up. */
export function whatsOn<T extends Task>(tasks: readonly T[], picks: readonly TodayPick[], { today, meId, members, who }: Seen): WhatsOn<T> {
  const shared = sharesTasks(members);
  const justMe = shared && who === "me";
  const forMe = (task: T) => {
    if (!justMe) return true;
    const id = assigneeOf(task, members);
    return id === null || id === meId;
  };
  const open = tasks.filter((task) => !isFinished(task.status));
  // Who picked what today: in a shared space everyone's, unless it's just you.
  const pickers = new Map<string, string[]>();
  for (const pick of picks) {
    if (pick.day !== today || (justMe && pick.by !== meId)) continue;
    const by = pickers.get(pick.itemId) ?? [];
    if (pick.by !== null && !by.includes(pick.by)) by.push(pick.by);
    pickers.set(pick.itemId, by);
  }
  const firm: TodayEntry<T>[] = open
    .filter((task) => task.dueDate !== null && task.dueDate <= today && forMe(task))
    .sort(byDue)
    .map((task) => ({ task, why: task.dueDate !== null && task.dueDate < today ? "overdue" : "due", by: pickers.get(task.id) ?? [] }));
  const firmIds = new Set(firm.map((entry) => entry.task.id));
  const byId = new Map(open.map((task) => [task.id, task]));
  const picked: TodayEntry<T>[] = [...pickers].flatMap(([id, by]) => {
    const task = byId.get(id);
    return task && !firmIds.has(id) ? [{ task, why: "picked" as const, by }] : [];
  });
  const shown = new Set([...firmIds, ...pickers.keys()]);
  const coming = open.filter((task) => task.dueDate !== null && !shown.has(task.id) && forMe(task)).sort(byDue);
  return {
    today: [...firm, ...picked],
    leftovers: leftoversOf(tasks, picks, today, meId),
    thisWeek: coming.filter((task) => task.dueDate !== null && dueGroupOf(task.dueDate, today) === "week"),
    later: coming.filter((task) => task.dueDate !== null && dueGroupOf(task.dueDate, today) === "later"),
  };
}

export type Suggestion<T> = { task: T; why: { kind: "leftover"; day: string } | { kind: "doing" } | { kind: "due"; day: string } };

/**
 * What Choose for today offers: suggestions first (left from before, what
 * you're doing, what's due this week), then each area's and project's
 * other tasks, in the order the projects are given. Never Someday, done,
 * steps, someone else's tasks, or what's already firm in Today.
 */
export function todayChoices<T extends Task>(
  tasks: readonly T[],
  picks: readonly TodayPick[],
  projects: readonly { id: string }[],
  { today, meId, members }: Omit<Seen, "who">,
): { suggested: Suggestion<T>[]; groups: { projectId: string; tasks: T[] }[] } {
  const shared = sharesTasks(members);
  const places = new Set(projects.map((project) => project.id));
  const candidates = tasks.filter((task) => {
    if (isFinished(task.status) || task.status === "backlog" || task.parentItemId !== null) return false;
    if (task.projectId === null || !places.has(task.projectId)) return false;
    if (task.dueDate !== null && task.dueDate <= today) return false;
    const id = shared ? assigneeOf(task, members) : null;
    return id === null || id === meId;
  });
  const ids = new Set(candidates.map((task) => task.id));
  const suggested: Suggestion<T>[] = [];
  const taken = new Set<string>();
  const suggest = (task: T, why: Suggestion<T>["why"]) => {
    if (taken.has(task.id) || !ids.has(task.id)) return;
    taken.add(task.id);
    suggested.push({ task, why });
  };
  const left = leftoversOf(candidates, picks, today, meId);
  for (const task of left?.tasks ?? []) suggest(task, { kind: "leftover", day: left?.day ?? today });
  for (const task of candidates.filter((t) => t.status === "in_progress").sort(byDue)) suggest(task, { kind: "doing" });
  const soon = addDays(today, WEEK_DAYS);
  for (const task of candidates.filter((t) => t.dueDate !== null && t.dueDate <= soon).sort(byDue)) suggest(task, { kind: "due", day: task.dueDate ?? today });
  const bySort = (a: T, b: T) => (a.sortKey ?? "").localeCompare(b.sortKey ?? "") || a.id.localeCompare(b.id);
  const groups = projects
    .map((project) => ({ projectId: project.id, tasks: candidates.filter((task) => task.projectId === project.id && !taken.has(task.id)).sort(bySort) }))
    .filter((group) => group.tasks.length > 0);
  return { suggested, groups };
}

/** What to call the day picks were left from: "yesterday", a weekday in the last week ("Friday"), else the date ("12 Nov"). */
export function leftoverDayName(day: string, today: string): string {
  const days = daysBetween(day, today);
  const date = new Date(`${day}T00:00:00Z`);
  if (days === 1) return "yesterday";
  if (days > 1 && days < 7) return date.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
