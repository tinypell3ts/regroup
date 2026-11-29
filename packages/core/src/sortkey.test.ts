import { describe, expect, test } from "bun:test";
import { compareBySortKey, isSortKey, keyBetween, moveTo, placeAt, type Sortable } from "./sortkey";

describe("keyBetween", () => {
  test.each([
    ["an empty list", null, null],
    ["the start", null, "V"],
    ["the end", "V", null],
    ["two neighbours", "V", "k"],
    ["neighbours one digit apart", "V", "W"],
    ["a key and a longer one", "V", "V5"],
    ["keys sharing a long prefix", "abc1", "abc2"],
    ["near the top", "zzzz", null],
    ["near the bottom", null, "0001"],
  ])("finds a key in %s", (_, a, b) => {
    const key = keyBetween(a, b);
    expect(isSortKey(key)).toBe(true);
    if (a !== null) expect(key > a).toBe(true);
    if (b !== null) expect(key < b).toBe(true);
  });

  test("starts a list in the middle", () => {
    expect(keyBetween(null, null)).toBe("V");
  });

  test.each([
    ["V", "X", "W"],
    ["V", "W", "VV"],
    ["V", null, "l"],
    [null, "V", "G"],
  ])("uses the shortest key there's room for: between %p and %p is %p", (a, b, expected) => {
    expect(keyBetween(a, b)).toBe(expected);
  });

  test("keys stay short when rows are added at the end", () => {
    let key: string | null = null;
    for (let i = 0; i < 100; i++) key = keyBetween(key, null);
    expect(key?.length).toBeLessThanOrEqual(20);
  });

  test("a thousand inserts into the same gap stay in order", () => {
    let low = "V";
    const high = "W";
    for (let i = 0; i < 1000; i++) {
      const key = keyBetween(low, high);
      expect(key > low && key < high).toBe(true);
      low = key;
    }
  });

  test.each([
    ["keys in the wrong order", "k", "V"],
    ["the same key twice", "V", "V"],
    ["a key ending in 0", "V0", null],
    ["a key with other characters", "V-", null],
    ["an empty key", "", null],
  ])("refuses %s", (_, a, b) => {
    expect(() => keyBetween(a, b)).toThrow(RangeError);
  });
});

describe("compareBySortKey", () => {
  test("orders by key, then id, with rows without a key last", () => {
    const rows: Sortable[] = [
      { id: "c", sortKey: null },
      { id: "b", sortKey: "k" },
      { id: "a", sortKey: null },
      { id: "z", sortKey: "V" },
      { id: "a", sortKey: "k" },
    ];
    expect([...rows].sort(compareBySortKey).map((r) => `${r.id}:${r.sortKey}`)).toEqual(["z:V", "a:k", "b:k", "a:null", "c:null"]);
  });
});

// Where each row ends up once a placement's keys are applied.
function orderAfter(rows: readonly Sortable[], index: number): string[] {
  const { key, rekey } = placeAt(rows, index);
  const keys = new Map(rekey.map((r) => [r.id, r.key]));
  return [...rows.map((r) => ({ id: r.id, sortKey: keys.get(r.id) ?? r.sortKey })), { id: "new", sortKey: key }]
    .sort(compareBySortKey)
    .map((r) => r.id);
}

function insertAt(ids: string[], index: number): string[] {
  return [...ids.slice(0, index), "new", ...ids.slice(index)];
}

describe("placeAt", () => {
  const rows = (...keys: (string | null)[]) =>
    keys.map((sortKey, i): Sortable => ({ id: String.fromCharCode(97 + i), sortKey })).sort(compareBySortKey);

  test.each([
    ["an empty list", rows(), 0],
    ["the start", rows("V", "k"), 0],
    ["between two rows", rows("V", "k"), 1],
    ["the end", rows("V", "k"), 2],
    ["between rows that share a key", rows("V", "V", "k"), 1],
    ["among three rows that share a key", rows("V", "V", "V"), 2],
    ["before rows that share a key", rows("V", "V"), 0],
    ["among rows without a key", rows("V", null, null), 2],
    ["before rows without a key", rows(null, null), 0],
  ])("puts a row exactly where it goes: %s", (_, list, index) => {
    expect(orderAfter(list, index)).toEqual(insertAt(list.map((r) => r.id), index));
  });

  test("changes no other row when the neighbours' keys differ", () => {
    expect(placeAt(rows("V", "k"), 1).rekey).toEqual([]);
  });

  test("lands exactly where it's put in thousands of random lists", () => {
    let seed = 42;
    const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    const pool = ["V", "W", "k", "k5", null];
    for (let run = 0; run < 5000; run++) {
      const list = rows(...Array.from({ length: Math.floor(random() * 7) }, () => pool[Math.floor(random() * pool.length)] ?? null));
      const index = Math.floor(random() * (list.length + 1));
      expect(orderAfter(list, index)).toEqual(insertAt(list.map((r) => r.id), index));
    }
  });

  test("two devices placing a row in the same gap offline still agree on the order", () => {
    const list = rows("V", "k");
    const fromA = { id: "row-from-a", sortKey: placeAt(list, 1).key };
    const fromB = { id: "row-from-b", sortKey: placeAt(list, 1).key };
    expect(fromA.sortKey).toBe(fromB.sortKey);
    const onA = [...list, fromA, fromB].sort(compareBySortKey).map((r) => r.id);
    const onB = [...list, fromB, fromA].sort(compareBySortKey).map((r) => r.id);
    expect(onA).toEqual(onB);
    expect(onA).toEqual(["a", "row-from-a", "row-from-b", "b"]);
  });

  test("refuses a position outside the list", () => {
    expect(() => placeAt(rows("V"), 2)).toThrow(RangeError);
    expect(() => placeAt(rows("V"), -1)).toThrow(RangeError);
  });
});

describe("moveTo", () => {
  const list: Sortable[] = [
    { id: "a", sortKey: "F" },
    { id: "b", sortKey: "V" },
    { id: "c", sortKey: "V" },
    { id: "d", sortKey: null },
  ];
  const after = (id: string, toIndex: number) => {
    const { key, rekey } = moveTo(list, id, toIndex);
    const keys = new Map([...rekey.map((r): [string, string] => [r.id, r.key]), [id, key]]);
    return list
      .map((r) => ({ id: r.id, sortKey: keys.get(r.id) ?? r.sortKey }))
      .sort(compareBySortKey)
      .map((r) => r.id);
  };

  test.each([
    ["the first row to the end", "a", 3, ["b", "c", "d", "a"]],
    ["the last row to the start", "d", 0, ["d", "a", "b", "c"]],
    ["a row between two that share a key", "a", 1, ["b", "a", "c", "d"]],
    ["a row to where it already is", "b", 1, ["a", "b", "c", "d"]],
  ])("moves %s", (_, id, toIndex, expected) => {
    expect(after(id, toIndex)).toEqual(expected);
  });

  test("refuses a row that isn't in the list", () => {
    expect(() => moveTo(list, "z", 0)).toThrow(RangeError);
  });
});
