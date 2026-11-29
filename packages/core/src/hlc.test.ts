import { describe, expect, test } from "bun:test";
import {
  MAX_COUNTER,
  MAX_DRIFT_MS,
  compare,
  decode,
  encode,
  isTooFarAhead,
  receive,
  start,
  tick,
  type Hlc,
} from "./hlc";

const at = (wall: number, counter: number, node = "a"): Hlc => ({ wall, counter, node });

describe("tick", () => {
  test.each([
    ["the wall clock has moved on", at(1000, 5), 2000, at(2000, 0)],
    ["the wall clock hasn't moved", at(1000, 5), 1000, at(1000, 6)],
    ["the wall clock went backwards", at(1000, 5), 400, at(1000, 6)],
    ["the first change on a device", start("a"), 1000, at(1000, 0)],
  ])("when %s", (_, local, now, expected) => {
    expect(tick(local, now)).toEqual(expected);
  });

  test("refuses to overflow the counter", () => {
    expect(() => tick(at(1000, MAX_COUNTER), 1000)).toThrow(RangeError);
  });
});

describe("receive", () => {
  test.each([
    ["the wall clock is ahead of both", at(1000, 3), at(1500, 7, "b"), 2000, at(2000, 0)],
    ["the local reading is ahead", at(3000, 3), at(1500, 7, "b"), 2000, at(3000, 4)],
    ["the remote reading is ahead", at(1000, 3), at(3000, 7, "b"), 2000, at(3000, 8)],
    ["both readings share a wall time ahead of the clock", at(3000, 3), at(3000, 7, "b"), 2000, at(3000, 8)],
    ["all three share a wall time", at(2000, 9), at(2000, 7, "b"), 2000, at(2000, 10)],
  ])("when %s", (_, local, remote, now, expected) => {
    expect(receive(local, remote, now)).toEqual(expected);
  });

  test("keeps this device's node", () => {
    expect(receive(at(1000, 0, "a"), at(5000, 0, "b"), 0).node).toBe("a");
  });
});

describe("compare", () => {
  test.each([
    ["earlier wall time", at(1000, 9, "z"), at(2000, 0, "a"), -1],
    ["later wall time", at(2000, 0, "a"), at(1000, 9, "z"), 1],
    ["same wall time, lower counter", at(1000, 1, "z"), at(1000, 2, "a"), -1],
    ["same wall time and counter, lower node", at(1000, 1, "a"), at(1000, 1, "b"), -1],
    ["the same reading", at(1000, 1, "a"), at(1000, 1, "a"), 0],
  ])("%s", (_, a, b, sign) => {
    expect(Math.sign(compare(a, b))).toBe(sign);
  });
});

describe("two devices", () => {
  test("an edit made after receiving another is later, even with a clock behind", () => {
    const fromA = tick(start("a"), 10_000);
    // B's clock is five seconds behind A's.
    const bSeen = receive(start("b"), fromA, 5_000);
    const fromB = tick(bSeen, 5_001);
    expect(compare(fromB, fromA)).toBeGreaterThan(0);
  });

  test("between edits made without seeing each other, the later wall time wins", () => {
    const fromA = tick(start("a"), 10_000);
    const fromB = tick(start("b"), 20_000);
    expect(compare(fromB, fromA)).toBeGreaterThan(0);
  });

  test("so a clock running ahead wins over an edit made later in real time", () => {
    // A edits at real time 20s; B edited at real time 10s, but B's clock
    // runs a minute fast. Neither had seen the other's edit.
    const fromA = tick(start("a"), 20_000);
    const fromB = tick(start("b"), 10_000 + 60_000);
    expect(compare(fromB, fromA)).toBeGreaterThan(0);
  });

  test("the same wall time and counter on two devices still has an order", () => {
    const fromA = tick(start("a"), 10_000);
    const fromB = tick(start("b"), 10_000);
    expect(compare(fromA, fromB)).toBeLessThan(0);
    expect(compare(fromB, fromA)).toBeGreaterThan(0);
  });
});

describe("isTooFarAhead", () => {
  const now = 1_000_000_000;
  test.each([
    ["behind the server", now - 5_000, false],
    ["level with the server", now, false],
    ["exactly at the limit", now + MAX_DRIFT_MS, false],
    ["past the limit", now + MAX_DRIFT_MS + 1, true],
  ])("a reading %s", (_, wall, expected) => {
    expect(isTooFarAhead(at(wall, 0), now)).toBe(expected);
  });
});

describe("encode and decode", () => {
  test.each([
    [at(0, 0, "a")],
    [at(1_764_460_800_000, 0, "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f")],
    [at(1_764_460_800_000, MAX_COUNTER, "b")],
  ])("round trips %o", (reading) => {
    expect(decode(encode(reading))).toEqual(reading);
  });

  test("encodes to fixed-width text", () => {
    expect(encode(at(1_764_460_800_000, 26, "a"))).toBe("001764460800000:001a:a");
  });

  test("sorts as text in the same order as compare", () => {
    const readings = [
      at(2000, 0, "a"),
      at(1000, 300, "a"),
      at(1000, 2, "b"),
      at(1000, 2, "a"),
      at(10_000, 0, "a"),
      at(999, MAX_COUNTER, "z"),
    ];
    const byCompare = [...readings].sort(compare).map(encode);
    const byText = readings.map(encode).sort();
    expect(byText).toEqual(byCompare);
  });

  test.each([
    ["empty text", ""],
    ["a short wall time", "1000:0000:a"],
    ["an uppercase counter", "000000000001000:00AF:a"],
    ["a missing node", "000000000001000:0000:"],
    ["a node with a colon", "000000000001000:0000:a:b"],
    ["an uppercase node", "000000000001000:0000:A"],
  ])("rejects %s", (_, text) => {
    expect(decode(text)).toBeUndefined();
  });

  test("refuses a node that wouldn't sort the same in SQLite", () => {
    expect(() => start("Device A")).toThrow(RangeError);
  });
});
