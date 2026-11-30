import { describe, expect, test } from "bun:test";
import { dueGroupOf, dueGroups, type DueGroup } from "./due";

const today = "2026-11-30";

describe("due tasks", () => {
  test.each<[string, DueGroup]>([
    ["2026-11-29", "overdue"],
    ["2025-01-01", "overdue"],
    ["2026-11-30", "today"],
    ["2026-12-01", "week"],
    ["2026-12-07", "week"],
    ["2026-12-08", "later"],
    ["2027-06-01", "later"],
  ])("due %s is %s", (due, group) => {
    expect(dueGroupOf(due, today)).toBe(group);
  });

  test("groups unfinished tasks with a due date, soonest first in each", () => {
    const task = (title: string, dueDate: string | null, status = "todo") => ({ title, dueDate, status });
    const groups = dueGroups(
      [
        task("Book the van", "2026-12-20"),
        task("Pay the deposit", "2026-11-28"),
        task("Sign the lease", "2026-11-20"),
        task("Call the vet", "2026-11-30", "in_progress"),
        task("Buy seeds", "2026-12-02"),
        task("Already done", "2026-11-30", "done"),
        task("Dropped", "2026-11-30", "cancelled"),
        task("Some day", null),
        task("Apply for permit", "2026-12-02"),
      ],
      today,
    );
    expect(groups.map((g) => [g.group, g.tasks.map((t) => t.title)])).toEqual([
      ["overdue", ["Sign the lease", "Pay the deposit"]],
      ["today", ["Call the vet"]],
      ["week", ["Apply for permit", "Buy seeds"]],
      ["later", ["Book the van"]],
    ]);
  });

  test("leaves out empty groups", () => {
    expect(dueGroups([{ title: "Later on", dueDate: "2027-01-01", status: "todo" }], today).map((g) => g.group)).toEqual(["later"]);
    expect(dueGroups([], today)).toEqual([]);
  });
});
