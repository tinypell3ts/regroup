import { describe, expect, test } from "bun:test";
import { conflicts, endOf, inLoops, isBlocked, resolveConflicts, shiftDependants, startOf, wouldLoop, type Dependency, type Task } from "./schedule";

// A task: start and due dates as "MM-DD" in 2027, or null.
function task(id: string, start: string | null, due: string | null, extra: Partial<Task> = {}): Task {
  const day = (md: string | null) => (md === null ? null : `2027-${md}`);
  return { id, startDate: day(start), dueDate: day(due), isMilestone: false, finished: false, ...extra };
}
const tasks = (...list: Task[]) => new Map(list.map((t) => [t.id, t]));
// "a>b" means b can't start before a is due.
const deps = (...links: string[]): Dependency[] =>
  links.map((link) => {
    const [blockerId = "", blockedId = ""] = link.split(">");
    return { blockerId, blockedId };
  });

describe("startOf and endOf", () => {
  test.each([
    ["start and due", task("a", "03-01", "03-05"), "2027-03-01", "2027-03-05"],
    ["only a due date", task("a", null, "03-05"), "2027-03-05", "2027-03-05"],
    ["only a start date", task("a", "03-01", null), "2027-03-01", "2027-03-01"],
    ["no dates", task("a", null, null), null, null],
    ["a milestone, ignoring any start", task("a", "03-01", "03-05", { isMilestone: true }), "2027-03-05", "2027-03-05"],
  ])("%s", (_, t, start, end) => {
    expect(startOf(t)).toBe(start);
    expect(endOf(t)).toBe(end);
  });
});

describe("isBlocked", () => {
  const all = tasks(task("a", null, null), task("b", null, null), task("done", null, null, { finished: true }), task("c", null, null));
  test.each([
    ["nothing it depends on", "c", deps(), false],
    ["an unfinished blocker", "b", deps("a>b"), true],
    ["a finished blocker", "b", deps("done>b"), false],
    ["one finished, one not", "b", deps("done>b", "a>b"), true],
    ["a blocker that no longer exists", "b", deps("gone>b"), false],
    ["it blocks something, but nothing blocks it", "a", deps("a>b"), false],
  ])("%s → %p", (_, id, links, expected) => expect(isBlocked(id, all, links)).toBe(expected));
});

describe("wouldLoop", () => {
  test.each([
    ["depending on itself", deps(), "a", "a", true],
    ["a new link", deps(), "a", "b", false],
    ["the reverse of a link", deps("a>b"), "b", "a", true],
    ["closing a longer loop", deps("a>b", "b>c"), "c", "a", true],
    ["a shortcut, not a loop", deps("a>b", "b>c"), "a", "c", false],
    ["a separate chain", deps("a>b", "c>d"), "b", "c", false],
    ["a diamond", deps("a>b", "a>c", "b>d"), "c", "d", false],
  ])("%s → %p", (_, links, blocker, blocked, expected) => expect(wouldLoop(links, blocker, blocked)).toBe(expected));
});

describe("inLoops", () => {
  test.each([
    ["no links", deps(), []],
    ["a chain", deps("a>b", "b>c"), []],
    ["two made offline that loop", deps("a>b", "b>a"), ["a", "b"]],
    ["a longer loop, with a tail", deps("a>b", "b>c", "c>a", "c>d"), ["a", "b", "c"]],
    ["a task depending on itself", deps("a>a", "a>b"), ["a"]],
    ["two separate loops", deps("a>b", "b>a", "c>d", "d>c", "b>c"), ["a", "b", "c", "d"]],
  ])("%s → %p", (_, links, expected) => expect([...inLoops(links)].sort()).toEqual(expected));
});

describe("conflicts", () => {
  test.each([
    ["starting after the blocker is due", tasks(task("a", "03-01", "03-05"), task("b", "03-06", "03-09")), []],
    ["starting the day the blocker is due", tasks(task("a", "03-01", "03-05"), task("b", "03-05", "03-09")), []],
    ["starting two days before", tasks(task("a", "03-01", "03-05"), task("b", "03-03", "03-09")), [{ blockerId: "a", blockedId: "b", days: 2 }]],
    ["a blocked item with only a due date, before", tasks(task("a", "03-01", "03-05"), task("b", null, "03-04")), [{ blockerId: "a", blockedId: "b", days: 1 }]],
    ["a blocker with only a start date", tasks(task("a", "03-05", null), task("b", "03-03", "03-09")), [{ blockerId: "a", blockedId: "b", days: 2 }]],
    ["a milestone blocker", tasks(task("a", null, "03-05", { isMilestone: true }), task("b", "03-04", "03-09")), [{ blockerId: "a", blockedId: "b", days: 1 }]],
    ["a finished blocker", tasks(task("a", "03-01", "03-05", { finished: true }), task("b", "03-03", "03-09")), []],
    ["a finished blocked item", tasks(task("a", "03-01", "03-05"), task("b", "03-03", "03-09", { finished: true })), []],
    ["no dates on the blocked item", tasks(task("a", "03-01", "03-05"), task("b", null, null)), []],
    ["no dates on the blocker", tasks(task("a", null, null), task("b", "03-03", "03-09")), []],
    ["a blocker that no longer exists", tasks(task("b", "03-03", "03-09")), []],
  ])("%s", (_, all, expected) => expect(conflicts(all, deps("a>b"))).toEqual(expected));
});

describe("shiftDependants", () => {
  const moves = (all: Map<string, Task>, links: Dependency[], root = "a") =>
    Object.fromEntries(shiftDependants(root, all, links).map((m) => [m.id, [m.startDate?.slice(5) ?? null, m.dueDate?.slice(5) ?? null]]));

  test.each([
    ["nothing to move", tasks(task("a", "03-01", "03-05"), task("b", "03-06", "03-09")), deps("a>b"), {}],
    [
      "one item, keeping its length",
      tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09")),
      deps("a>b"),
      { b: ["03-10", "03-13"] },
    ],
    [
      "a chain, each as little as needed",
      tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09"), task("c", "03-12", "03-15")),
      deps("a>b", "b>c"),
      { b: ["03-10", "03-13"], c: ["03-13", "03-16"] },
    ],
    [
      "not a later item that already fits",
      tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09"), task("c", "03-20", "03-22")),
      deps("a>b", "b>c"),
      { b: ["03-10", "03-13"] },
    ],
    [
      "waiting for the latest of two blockers",
      tasks(task("a", "03-01", "03-10"), task("x", "03-01", "03-12"), task("b", "03-05", "03-06")),
      deps("a>b", "x>b"),
      { b: ["03-12", "03-13"] },
    ],
    [
      "a diamond, the joining item moving once, to fit both",
      tasks(task("a", "03-01", "03-10"), task("b", "03-05", "03-06"), task("c", "03-05", "03-08"), task("d", "03-07", "03-07")),
      deps("a>b", "a>c", "b>d", "c>d"),
      { b: ["03-10", "03-11"], c: ["03-10", "03-13"], d: ["03-13", "03-13"] },
    ],
    [
      "a milestone, by its date",
      tasks(task("a", "03-01", "03-10"), task("b", null, "03-08", { isMilestone: true })),
      deps("a>b"),
      { b: [null, "03-10"] },
    ],
    ["not a finished item", tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09", { finished: true })), deps("a>b"), {}],
    ["not an item without dates", tasks(task("a", "03-01", "03-10"), task("b", null, null)), deps("a>b"), {}],
    ["nothing, when the root itself is finished", tasks(task("a", "03-01", "03-10", { finished: true }), task("b", "03-06", "03-09")), deps("a>b"), {}],
    [
      "not what doesn't depend on the root",
      tasks(task("a", "03-01", "03-10"), task("x", "03-01", "03-10"), task("y", "03-02", "03-03")),
      deps("x>y"),
      {},
    ],
    [
      "not items caught in a loop",
      tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09"), task("c", "03-06", "03-09")),
      deps("a>b", "b>c", "c>b"),
      {},
    ],
  ])("%s", (_, all, links, expected) => expect(moves(all, links)).toEqual(expected));

  test("leaves no conflicts downstream", () => {
    const all = tasks(task("a", "03-01", "03-20"), task("b", "03-02", "03-04"), task("c", "03-03", "03-05"), task("d", "03-01", "03-30"));
    const links = deps("a>b", "b>c", "a>c", "d>c");
    const moved = new Map(all);
    for (const m of shiftDependants("a", all, links)) moved.set(m.id, { ...(all.get(m.id) as Task), startDate: m.startDate, dueDate: m.dueDate });
    expect(conflicts(moved, links)).toEqual([]);
  });
});

describe("resolveConflicts", () => {
  const after = (all: Map<string, Task>, links: Dependency[]) => {
    const moved = new Map(all);
    for (const m of resolveConflicts(all, links)) {
      const t = all.get(m.id);
      if (t) moved.set(m.id, { ...t, startDate: m.startDate, dueDate: m.dueDate });
    }
    return moved;
  };

  test.each([
    ["no conflicts: nothing moves", tasks(task("a", "03-01", "03-05"), task("b", "03-06", "03-09")), deps("a>b"), []],
    ["one conflict", tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09")), deps("a>b"), ["b"]],
    [
      "two separate conflicts at once",
      tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09"), task("x", "03-01", "03-20"), task("y", "03-05", "03-06")),
      deps("a>b", "x>y"),
      ["b", "y"],
    ],
    [
      "a conflict further on that shifting makes",
      tasks(task("a", "03-01", "03-10"), task("b", "03-06", "03-09"), task("c", "03-11", "03-12")),
      deps("a>b", "b>c"),
      ["b", "c"],
    ],
  ])("%s", (_, all, links, movedIds) => {
    expect(resolveConflicts(all, links).map((m) => m.id).sort()).toEqual(movedIds);
    expect(conflicts(after(all, links), links)).toEqual([]);
  });

  test("leaves a loop's conflicts, which only removing a link can fix", () => {
    const all = tasks(task("a", "03-01", "03-10"), task("b", "03-05", "03-12"));
    const links = deps("a>b", "b>a");
    expect(resolveConflicts(all, links)).toEqual([]);
  });
});
