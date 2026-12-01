import { describe, expect, test } from "bun:test";
import type { TodayPick } from "./store";
import { claimsOnPick, leftoverDayName, leftoversOf, todayChoices, whatsOn, type Who } from "./today";

const TODAY = "2026-12-03";
const me = { id: "me" };
const sam = { id: "sam" };

type T = { id: string; title: string; status: string | null; dueDate: string | null; assigneeId: string | null; projectId: string | null; parentItemId: string | null; sortKey: string | null };
const task = (id: string, fields: Partial<T> = {}): T => ({ id, title: id, status: "todo", dueDate: null, assigneeId: null, projectId: "home", parentItemId: null, sortKey: id, ...fields });
let n = 0;
const pick = (itemId: string, day: string, by = "me"): TodayPick => ({ id: `p${String(++n).padStart(3, "0")}`, itemId, day, by });

describe("whatsOn", () => {
  const tasks = [
    task("insurance", { dueDate: "2026-12-02" }),
    task("form", { dueDate: TODAY, assigneeId: "sam" }),
    task("haircut"),
    task("venues", { dueDate: "2026-12-06" }),
    task("deposit", { dueDate: "2027-01-12" }),
    task("done", { dueDate: TODAY, status: "done" }),
    task("samsday"),
  ];
  const picks = [pick("haircut", TODAY), pick("venues", TODAY), pick("samsday", TODAY, "sam"), pick("insurance", TODAY)];
  const view = (who: Who, members = [me, sam]) => whatsOn(tasks, picks, { today: TODAY, meId: "me", members, who });

  const cases: [string, ReturnType<typeof view>, string[], string[], string[]][] = [
    // A task both due and picked shows once, as due; picks come after what's firm.
    ["everyone's day", view("everyone"), ["insurance:overdue", "form:due", "haircut:picked", "venues:picked", "samsday:picked"], [], ["deposit"]],
    ["just yours leaves out Sam's tasks and picks", view("me"), ["insurance:overdue", "haircut:picked", "venues:picked"], [], ["deposit"]],
    ["alone, there's only one day", view("me", [me]), ["insurance:overdue", "form:due", "haircut:picked", "venues:picked", "samsday:picked"], [], ["deposit"]],
  ];
  test.each(cases)("%s", (_, shown, today, thisWeek, later) => {
    expect(shown.today.map((e) => `${e.task.id}:${e.why}`)).toEqual(today);
    expect(shown.thisWeek.map((t) => t.id)).toEqual(thisWeek);
    expect(shown.later.map((t) => t.id)).toEqual(later);
  });

  test("what's due this week and not picked is coming up", () => {
    const shown = whatsOn([task("venues", { dueDate: "2026-12-06" })], [], { today: TODAY, meId: "me", members: [me], who: "everyone" });
    expect(shown.thisWeek.map((t) => t.id)).toEqual(["venues"]);
  });

  test("everyone can see who picked what", () => {
    expect(view("everyone").today.find((e) => e.task.id === "samsday")?.by).toEqual(["sam"]);
  });
});

describe("leftoversOf", () => {
  const tasks = [task("dentist"), task("milk"), task("venues"), task("finished", { status: "done" })];
  const cases: [string, TodayPick[], string | undefined, string[]][] = [
    ["nothing picked before", [pick("milk", TODAY)], undefined, []],
    ["yesterday's unfinished ones", [pick("dentist", "2026-12-02"), pick("finished", "2026-12-02")], "2026-12-02", ["dentist"]],
    ["after a weekend, Friday's", [pick("dentist", "2026-11-27"), pick("milk", "2026-11-27")], "2026-11-27", ["dentist", "milk"]],
    ["only the latest day; older ones have dropped off", [pick("venues", "2026-11-30"), pick("dentist", "2026-12-02")], "2026-12-02", ["dentist"]],
    ["not one picked again today", [pick("dentist", "2026-12-02"), pick("milk", "2026-12-02"), pick("milk", TODAY)], "2026-12-02", ["dentist"]],
    ["nothing, once they're all kept", [pick("dentist", "2026-12-02"), pick("dentist", TODAY)], undefined, []],
    ["not someone else's", [pick("dentist", "2026-12-02", "sam")], undefined, []],
  ];
  test.each(cases)("%s", (_, picks, day, ids) => {
    const left = leftoversOf(tasks, picks, TODAY, "me");
    expect(left?.day).toBe(day);
    expect(left?.tasks.map((t) => t.id) ?? []).toEqual(ids);
  });
});

describe("claimsOnPick", () => {
  test.each([
    ["nobody's, in a shared space", null, [me, sam], true],
    ["already Sam's", "sam", [me, sam], false],
    ["already yours", "me", [me, sam], false],
    ["someone who has left reads as nobody's", "alex", [me, sam], true],
    ["alone, nothing to claim", null, [me], false],
  ] as const)("%s", (_, assigneeId, members, claims) => expect(claimsOnPick({ assigneeId }, members)).toBe(claims));
});

describe("todayChoices", () => {
  const tasks = [
    task("left", { projectId: "home" }),
    task("doing", { status: "in_progress", projectId: "wedding", sortKey: "b" }),
    task("soon", { dueDate: "2026-12-08", projectId: "wedding" }),
    task("someday", { status: "backlog" }),
    task("finished", { status: "done" }),
    task("step", { parentItemId: "left" }),
    task("sams", { assigneeId: "sam" }),
    task("firm", { dueDate: TODAY }),
    task("milk", { projectId: "home", sortKey: "z" }),
    task("bread", { projectId: "home", sortKey: "a" }),
    task("guests", { projectId: "wedding", sortKey: "c" }),
    task("binned", { projectId: "gone" }),
  ];
  const picks = [pick("left", "2026-12-02")];
  const { suggested, groups } = todayChoices(tasks, picks, [{ id: "home" }, { id: "wedding" }], { today: TODAY, meId: "me", members: [me, sam] });

  test("suggests what's left, what you're doing, then what's due this week", () => {
    expect(suggested.map((s) => `${s.task.id}:${s.why.kind}`)).toEqual(["left:leftover", "doing:doing", "soon:due"]);
  });

  test("then each area and project in order, leaving out Someday, done, steps, others' and firm tasks", () => {
    expect(groups.map((g) => `${g.projectId}:${g.tasks.map((t) => t.id).join(",")}`)).toEqual(["home:bread,milk", "wedding:guests"]);
  });

  test("alone, everything of yours is offered, whoever it's marked for", () => {
    const alone = todayChoices([task("sams", { assigneeId: "sam" })], [], [{ id: "home" }], { today: TODAY, meId: "me", members: [me] });
    expect(alone.groups.flatMap((g) => g.tasks.map((t) => t.id))).toEqual(["sams"]);
  });
});

describe("leftoverDayName", () => {
  test.each([
    ["2026-12-02", "yesterday"],
    ["2026-11-27", "Friday"],
    ["2026-11-20", "20 Nov"],
  ])("%s, seen on 3 December, is %p", (day, name) => expect(leftoverDayName(day, TODAY)).toBe(name));
});
