import { describe, expect, test } from "bun:test";
import type { Task } from "./schedule";
import { arrowPath, barOf, dayAt, dayX, dragged, mondays, months, visibleRange, weekday, type Grip, type Placed } from "./timeline";

const task = (start: string | null, due: string | null, extra: Partial<Task> = {}): Task => ({
  id: "t",
  startDate: start,
  dueDate: due,
  isMilestone: false,
  finished: false,
  ...extra,
});

describe("weekday", () => {
  test.each([
    ["2027-03-15", 0], // a Monday
    ["2027-03-17", 2],
    ["2027-03-21", 6], // a Sunday
  ])("%s → %d", (date, expected) => expect(weekday(date)).toBe(expected));
});

describe("visibleRange", () => {
  test.each([
    ["no dates: around today", [], "2027-03-17", { from: "2027-03-01", to: "2027-05-16" }],
    ["dates after today", ["2027-04-10", "2027-06-01"], "2027-03-17", { from: "2027-03-01", to: "2027-08-01" }],
    ["dates before today", ["2027-01-20"], "2027-03-17", { from: "2027-01-04", to: "2027-05-16" }],
    ["ignoring no dates and nonsense", [null, "soon", "2027-02-30"], "2027-03-17", { from: "2027-03-01", to: "2027-05-16" }],
  ])("%s", (_, dates, today, expected) => {
    const range = visibleRange(dates, today);
    expect(range).toEqual(expected);
    expect(weekday(range.from)).toBe(0);
    expect(weekday(range.to)).toBe(6);
  });
});

describe("dayX and dayAt", () => {
  test.each([
    ["2027-03-01", 0],
    ["2027-03-02", 16],
    ["2027-03-31", 480],
  ])("%s starts at %dpx", (date, x) => {
    expect(dayX(date, "2027-03-01", 16)).toBe(x);
    expect(dayAt(x, "2027-03-01", 16)).toBe(date);
    expect(dayAt(x + 15, "2027-03-01", 16)).toBe(date);
  });
});

describe("barOf", () => {
  const from = "2027-03-01";
  test.each([
    ["start and due", task("2027-03-03", "2027-03-05"), { x: 32, width: 48, milestone: false }],
    ["a single day", task("2027-03-03", "2027-03-03"), { x: 32, width: 16, milestone: false }],
    ["only a due date", task(null, "2027-03-05"), { x: 64, width: 16, milestone: false }],
    ["only a start date", task("2027-03-03", null), { x: 32, width: 16, milestone: false }],
    ["a milestone", task("2027-03-01", "2027-03-05", { isMilestone: true }), { x: 64, width: 16, milestone: true }],
    ["no dates", task(null, null), undefined],
  ])("%s", (_, t, expected) => expect(barOf(t, from, 16)).toEqual(expected));
});

describe("months", () => {
  test("splits the days shown into months, the first and last cut to what shows", () => {
    expect(months("2027-01-25", "2027-03-07")).toEqual([
      { month: "2027-01", firstDay: "2027-01-25", days: 7 },
      { month: "2027-02", firstDay: "2027-02-01", days: 28 },
      { month: "2027-03", firstDay: "2027-03-01", days: 7 },
    ]);
  });
});

describe("mondays", () => {
  test.each([
    ["from a Monday", "2027-03-01", "2027-03-21", ["2027-03-01", "2027-03-08", "2027-03-15"]],
    ["from midweek", "2027-03-03", "2027-03-15", ["2027-03-08", "2027-03-15"]],
  ])("%s", (_, from, to, expected) => expect(mondays(from, to)).toEqual(expected));
});

describe("dragged", () => {
  const cases: [string, Task, Grip, number, { startDate: string | null; dueDate: string | null }][] = [
    ["moving later", task("2027-03-03", "2027-03-05"), "move", 2, { startDate: "2027-03-05", dueDate: "2027-03-07" }],
    ["moving earlier", task("2027-03-03", "2027-03-05"), "move", -3, { startDate: "2027-02-28", dueDate: "2027-03-02" }],
    ["the start later", task("2027-03-03", "2027-03-05"), "start", 1, { startDate: "2027-03-04", dueDate: "2027-03-05" }],
    ["the start past the end stops at it", task("2027-03-03", "2027-03-05"), "start", 9, { startDate: "2027-03-05", dueDate: "2027-03-05" }],
    ["the end earlier", task("2027-03-03", "2027-03-05"), "end", -1, { startDate: "2027-03-03", dueDate: "2027-03-04" }],
    ["the end before the start stops at it", task("2027-03-03", "2027-03-05"), "end", -9, { startDate: "2027-03-03", dueDate: "2027-03-03" }],
    ["the end of an item with only a due date", task(null, "2027-03-05"), "end", 2, { startDate: "2027-03-05", dueDate: "2027-03-07" }],
    ["the start of an item with only a due date", task(null, "2027-03-05"), "start", -2, { startDate: "2027-03-03", dueDate: "2027-03-05" }],
    ["a milestone moves", task(null, "2027-03-05", { isMilestone: true }), "move", 3, { startDate: null, dueDate: "2027-03-08" }],
    ["a milestone doesn't stretch", task(null, "2027-03-05", { isMilestone: true }), "end", 3, { startDate: null, dueDate: "2027-03-05" }],
    ["no dates, nothing changes", task(null, null), "move", 3, { startDate: null, dueDate: null }],
    ["not moving at all", task("2027-03-03", "2027-03-05"), "move", 0, { startDate: "2027-03-03", dueDate: "2027-03-05" }],
  ];
  test.each(cases)("%s", (_, t, grip, days, expected) => expect(dragged(t, grip, days)).toEqual(expected));
});

describe("arrowPath", () => {
  const at = (x: number, width: number, row: number, milestone = false): Placed => ({ bar: { x, width, milestone }, row });
  test.each([
    [
      "to a later bar on a lower row: out, down, in",
      at(0, 64, 0),
      at(96, 32, 2),
      "M 64 20 H 72 V 100 H 96",
    ],
    [
      "to a bar on a row above",
      at(0, 64, 2),
      at(96, 32, 0),
      "M 64 100 H 72 V 20 H 96",
    ],
    [
      "to a bar starting too soon: doubling back between the rows",
      at(0, 64, 0),
      at(32, 32, 1),
      "M 64 20 H 72 V 40 H 24 V 60 H 32",
    ],
    [
      "from a milestone, from the diamond's tip",
      at(32, 16, 0, true),
      at(96, 32, 1),
      "M 47 20 H 55 V 60 H 96",
    ],
    [
      "to a milestone, to the diamond's tip",
      at(0, 32, 0),
      at(96, 16, 1, true),
      "M 32 20 H 40 V 60 H 97",
    ],
  ])("%s", (_, from, to, line) => {
    const path = arrowPath(from, to, 40);
    expect(path.line).toBe(line);
    // The head points at where the line ends.
    const end = line.split(" ").slice(-1)[0];
    expect(path.head).toContain(`L ${end} `);
  });
});
