import { z } from "zod";

// Dates are plain calendar days, `YYYY-MM-DD`, with no time and no time
// zone, so a date entered late at night never shows as the next day on
// another device. They compare as text in date order. The arithmetic
// runs on UTC midnights, where every day is exactly 24 hours long.

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether `text` is a real calendar day written `YYYY-MM-DD` (so not 2027-02-30). */
export function isDate(text: unknown): text is string {
  if (typeof text !== "string") return false;
  const match = DATE.exec(text);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
}

function toUtc(date: string): number {
  if (!isDate(date)) throw new RangeError(`not a date: ${date}`);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The day `days` after `date` (before it, if negative). */
export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** How many days `to` is after `from` (negative if it's before). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Today on this device: its own calendar, in its own time zone. */
export function localToday(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Whether something due on `due`, not yet finished, is late on `today`. */
export function isOverdue(due: string | null, finished: boolean, today: string): boolean {
  return due !== null && !finished && due < today;
}

/** A date as it's stored, read leniently: anything that isn't a real day reads as no date. */
export const StoredDate = z.unknown().transform((value) => (isDate(value) ? value : null));
