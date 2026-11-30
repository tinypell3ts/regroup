import { daysBetween } from "./dates";
import { isFinished } from "./store";

// What's coming up: every unfinished task with a due date, in groups by
// how soon it's due, soonest first in each. The Me page shows them.

export type DueGroup = "overdue" | "today" | "week" | "later";

/** How many days ahead still count as this week: the next seven. */
export const WEEK_DAYS = 7;

/** Which group a task due on `due` goes in, seen on `today` (both YYYY-MM-DD). */
export function dueGroupOf(due: string, today: string): DueGroup {
  const days = daysBetween(today, due);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return days <= WEEK_DAYS ? "week" : "later";
}

type Due = { dueDate: string | null; status: string | null; title: string | null };

/** The unfinished tasks with a due date, grouped and soonest first; empty groups left out. */
export function dueGroups<T extends Due>(tasks: readonly T[], today: string): { group: DueGroup; tasks: (T & { dueDate: string })[] }[] {
  const order: DueGroup[] = ["overdue", "today", "week", "later"];
  const due = tasks
    .filter((task): task is T & { dueDate: string } => task.dueDate !== null && !isFinished(task.status))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.title ?? "").localeCompare(b.title ?? ""));
  return order
    .map((group) => ({ group, tasks: due.filter((task) => dueGroupOf(task.dueDate, today) === group) }))
    .filter((group) => group.tasks.length > 0);
}
