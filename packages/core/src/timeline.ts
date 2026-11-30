import { addDays, daysBetween, isDate } from "./dates";
import { endOf, startOf, type Task } from "./schedule";

// Where things go on a timeline: which days it shows, where each bar and
// milestone falls, the months and weeks along the top, and what dragging
// a bar does to its dates. Calendar days throughout (YYYY-MM-DD), drawn
// as columns of equal width; the view only turns these into pixels.

/** Pixels per day at each zoom: weeks show most detail, quarters the most time. */
export const ZOOMS = { weeks: 40, months: 16, quarters: 6 } as const;
export type Zoom = keyof typeof ZOOMS;

const DAYS_BEFORE = 14;
const DAYS_AFTER = 60;

/** 0 for a Monday, up to 6 for a Sunday. */
export function weekday(date: string): number {
  if (!isDate(date)) throw new RangeError(`not a date: ${date}`);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/**
 * The days to show, `from` a Monday to `to` a Sunday: from two weeks
 * before the earliest date (or today, if that's earlier) to two months
 * after the latest (or today).
 */
export function visibleRange(dates: readonly (string | null)[], today: string): { from: string; to: string } {
  const known = [today, ...dates.filter((d): d is string => d !== null && isDate(d))];
  const earliest = known.reduce((a, b) => (b < a ? b : a));
  const latest = known.reduce((a, b) => (b > a ? b : a));
  const start = addDays(earliest, -DAYS_BEFORE);
  const end = addDays(latest, DAYS_AFTER);
  return { from: addDays(start, -weekday(start)), to: addDays(end, 6 - weekday(end)) };
}

/** How far across the timeline a day starts, in pixels. */
export function dayX(date: string, from: string, dayWidth: number): number {
  return daysBetween(from, date) * dayWidth;
}

/** The day under a point `x` pixels across the timeline. */
export function dayAt(x: number, from: string, dayWidth: number): string {
  return addDays(from, Math.floor(x / dayWidth));
}

/** Where a task's bar goes: a span of whole days, or one day for a milestone. Undefined without dates. */
export type Bar = Readonly<{ x: number; width: number; milestone: boolean }>;

export function barOf(task: Task, from: string, dayWidth: number): Bar | undefined {
  const start = startOf(task);
  const end = endOf(task);
  if (start === null || end === null) return undefined;
  return { x: dayX(start, from, dayWidth), width: (daysBetween(start, end) + 1) * dayWidth, milestone: task.isMilestone };
}

/** A month along the top: the day it starts on the timeline (or the first day shown) and how many of its days show. */
export type MonthMark = Readonly<{ month: string; firstDay: string; days: number }>;

export function months(from: string, to: string): MonthMark[] {
  const marks: MonthMark[] = [];
  let day = from;
  while (day <= to) {
    const month = day.slice(0, 7);
    let days = 0;
    while (day <= to && day.slice(0, 7) === month) {
      day = addDays(day, 1);
      days++;
    }
    marks.push({ month, firstDay: addDays(day, -days), days });
  }
  return marks;
}

/** Every Monday shown. */
export function mondays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = addDays(from, (7 - weekday(from)) % 7); day <= to; day = addDays(day, 7)) days.push(day);
  return days;
}

/** What's dragged: the whole bar, or one of its ends. */
export type Grip = "move" | "start" | "end";

/**
 * A task's dates after dragging `grip` by `days`. A bar keeps at least one
 * day, so an end can't pass the other; a milestone only moves. Afterwards
 * the task has both dates, so its bar stays as it was drawn.
 */
export function dragged(task: Task, grip: Grip, days: number): { startDate: string | null; dueDate: string | null } {
  const start = startOf(task);
  const end = endOf(task);
  if (start === null || end === null) return { startDate: task.startDate, dueDate: task.dueDate };
  if (task.isMilestone) return { startDate: task.startDate, dueDate: addDays(end, grip === "move" ? days : 0) };
  if (grip === "move") return { startDate: addDays(start, days), dueDate: addDays(end, days) };
  if (grip === "start") {
    const moved = addDays(start, days);
    return { startDate: moved > end ? end : moved, dueDate: end };
  }
  const moved = addDays(end, days);
  return { startDate: start, dueDate: moved < start ? start : moved };
}

/** Where a bar sits: its row (from the top) as well as its span. */
export type Placed = Readonly<{ bar: Bar; row: number }>;

// How far an arrow runs straight out of a bar before it turns.
const ELBOW = 8;
// A milestone's diamond reaches this far either side of its day's middle.
const DIAMOND = 7;

/**
 * The SVG path of an arrow from the end of a blocker's bar to the start of
 * what waits on it, with square corners: out of the blocker, down (or up)
 * to the other row, and in. When the blocked one starts too early to fit
 * that, the arrow doubles back between the rows. `head` is its arrowhead.
 */
export function arrowPath(from: Placed, to: Placed, rowHeight: number): { line: string; head: string } {
  const middle = (row: number) => row * rowHeight + rowHeight / 2;
  const sx = from.bar.milestone ? from.bar.x + from.bar.width / 2 + DIAMOND : from.bar.x + from.bar.width;
  const ex = to.bar.milestone ? to.bar.x + to.bar.width / 2 - DIAMOND : to.bar.x;
  const sy = middle(from.row);
  const ey = middle(to.row);
  const out = sx + ELBOW;
  const line =
    ex - out >= ELBOW
      ? `M ${sx} ${sy} H ${out} V ${ey} H ${ex}`
      : // Back round: down to between the rows, across, and in from the left.
        `M ${sx} ${sy} H ${out} V ${between(from.row, to.row, rowHeight)} H ${ex - ELBOW} V ${ey} H ${ex}`;
  return { line, head: `M ${ex - 5} ${ey - 4} L ${ex} ${ey} L ${ex - 5} ${ey + 4}` };
}

// The line between two rows (or below a row, if they're the same).
function between(a: number, b: number, rowHeight: number): number {
  return a === b ? (a + 1) * rowHeight : (Math.max(a, b)) * rowHeight;
}
