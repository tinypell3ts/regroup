import { describe, expect, test } from "bun:test";
import { encode, receive, start, tick } from "./hlc";
import { applyChange, applyChanges, valuesOf, wins, type RowVersions } from "./merge";

// An encoded reading for device `node` at wall time `wall`.
const stamp = (wall: number, node = "a", counter = 0) => encode({ wall, counter, node });
const set = (field: string, value: string | null, hlc: string) => ({ field, value, hlc });
const empty: RowVersions = {};

describe("wins", () => {
  test.each([
    ["nothing set yet", stamp(1000), undefined, true],
    ["a later reading", stamp(2000), stamp(1000), true],
    ["an earlier reading", stamp(1000), stamp(2000), false],
    ["the same reading again", stamp(1000), stamp(1000), false],
    ["the same wall time from a device that sorts later", stamp(1000, "b"), stamp(1000, "a"), true],
    ["a higher counter at the same wall time", stamp(1000, "a", 2), stamp(1000, "a", 1), true],
  ])("%s", (_, incoming, current, expected) => {
    expect(wins(incoming, current)).toBe(expected);
  });
});

describe("conflicts", () => {
  test("different fields edited on two devices: both are kept", () => {
    const row = applyChanges(empty, [set("title", "Paint hall", stamp(1000, "a")), set("status", "done", stamp(900, "b"))]);
    expect(valuesOf(row)).toEqual({ title: "Paint hall", status: "done" });
  });

  test.each([
    ["the earlier edit arrives first", false],
    ["the later edit arrives first", true],
  ])("the same field edited on two devices, %s: the later edit wins", (_, laterFirst) => {
    const earlier = set("title", "Paint hall", stamp(1000, "a"));
    const later = set("title", "Paint hall and stairs", stamp(2000, "b"));
    const row = applyChanges(empty, laterFirst ? [later, earlier] : [earlier, later]);
    expect(valuesOf(row)).toEqual({ title: "Paint hall and stairs" });
  });

  test("one device deletes the row while the other edits it: the row is deleted and the edit kept", () => {
    const row = applyChanges(empty, [
      set("deleted_at", "2026-11-29T10:00:00.000Z", stamp(1000, "a")),
      set("title", "Paint hall and stairs", stamp(1100, "b")),
    ]);
    expect(valuesOf(row)).toEqual({ deleted_at: "2026-11-29T10:00:00.000Z", title: "Paint hall and stairs" });
  });

  test("an edit made after seeing another wins, though its device's clock is behind", () => {
    const fromA = tick(start("a"), 10_000);
    const fromB = tick(receive(start("b"), fromA, 5_000), 5_001);
    const row = applyChanges(empty, [set("title", "B's title", encode(fromB)), set("title", "A's title", encode(fromA))]);
    expect(valuesOf(row)).toEqual({ title: "B's title" });
  });

  test("restoring a deleted row is a later change to its deleted_at", () => {
    const row = applyChanges(empty, [
      set("deleted_at", "2026-11-29T10:00:00.000Z", stamp(1000)),
      set("deleted_at", null, stamp(2000)),
    ]);
    expect(valuesOf(row)).toEqual({ deleted_at: null });
  });
});

describe("delivery", () => {
  test("the same change arriving twice changes nothing the second time", () => {
    const change = set("title", "Paint hall", stamp(1000));
    const first = applyChange(empty, change);
    const second = applyChange(first.row, change);
    expect(first.applied).toBe(true);
    expect(second.applied).toBe(false);
    expect(second.row).toBe(first.row);
  });

  test("an old change arriving late is ignored", () => {
    const row = applyChanges(empty, [set("title", "New", stamp(2000))]);
    const late = applyChange(row, set("title", "Old", stamp(1000)));
    expect(late.applied).toBe(false);
    expect(valuesOf(late.row)).toEqual({ title: "New" });
  });

  test("every arrival order gives the same row", () => {
    const changes = [
      set("title", "Get quotes", stamp(1000, "a")),
      set("title", "Get three quotes", stamp(3000, "b")),
      set("status", "todo", stamp(1000, "c")),
      set("status", "in_progress", stamp(2000, "a")),
      set("title", "Get two quotes", stamp(3000, "a")),
    ];
    const results = permutations(changes).map((order) => applyChanges(empty, order));
    for (const row of results) expect(row).toEqual(results[0] ?? empty);
    expect(valuesOf(results[0] ?? empty)).toEqual({ title: "Get three quotes", status: "in_progress" });
  });
});

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}
