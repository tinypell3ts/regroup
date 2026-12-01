import { daysBetween, isDate } from "@regroup/core";

// Calendar days (YYYY-MM-DD) for people to read, and to and from the
// date picker's Date objects, without ever passing through a time zone.

/** "Mon 15 Mar", with the year when it isn't `today`'s year: "Wed 15 Mar 2028". */
export function formatDay(date: string, today: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(y, m - 1, d)))
    .replace(",", "");
}

/** "15 Mar", with the year when it isn't `today`'s year: "15 Mar 2028". For rows. */
export function formatShortDay(date: string, today: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

const NEAR = new Map([
  [-1, "Yesterday"],
  [0, "Today"],
  [1, "Tomorrow"],
]);

/**
 * A task's day on its row, the same everywhere: "Today", "Tomorrow" or
 * "Yesterday", the weekday for the rest of the coming week ("Fri"), else
 * "15 Mar" (with the year when it isn't this one). Lower case for the
 * middle of a sentence: "Due tomorrow".
 */
export function formatRowDay(date: string, today: string, { midSentence = false } = {}): string {
  const days = daysBetween(today, date);
  const near = NEAR.get(days);
  if (near) return midSentence ? near.toLowerCase() : near;
  if (days > 1 && days < 7) {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    return new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
  }
  return formatShortDay(date, today);
}

/** The picker's local midnight for a day. */
export function toPickerDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** The day a picker's local Date falls on. */
export function fromPickerDate(picked: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${picked.getFullYear()}-${pad(picked.getMonth() + 1)}-${pad(picked.getDate())}`;
  if (!isDate(day)) throw new RangeError(`not a day: ${day}`);
  return day;
}
