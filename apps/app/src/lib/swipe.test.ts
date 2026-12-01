import { describe, expect, test } from "bun:test";
import { SWIPE_SLOP_PX, swipeDone, swipeIntent, type Intent } from "./swipe";

describe("swipeIntent", () => {
  const cases: [string, number, number, Intent][] = [
    ["hardly moved", 3, 2, "undecided"],
    ["just short of counting", SWIPE_SLOP_PX - 1, 0, "undecided"],
    ["right, straight", SWIPE_SLOP_PX, 0, "swipe"],
    ["right, a little downhill", 30, 10, "swipe"],
    ["right and up a little", 30, -10, "swipe"],
    ["diagonal is a scroll", 20, 20, "scroll"],
    ["down is a scroll", 2, 30, "scroll"],
    ["up is a scroll", 0, -30, "scroll"],
    ["left isn't a swipe", -30, 0, "scroll"],
  ];
  test.each(cases)("%s", (_name, dx, dy, expected) => {
    expect(swipeIntent(dx, dy)).toBe(expected);
  });

  const both: [string, number, number, Intent][] = [
    ["left, straight, on a row that swipes both ways", -30, 0, "swipe"],
    ["left and a little down", -30, 10, "swipe"],
    ["left but diagonal is a scroll", -20, 20, "scroll"],
    ["right still swipes", 30, 0, "swipe"],
  ];
  test.each(both)("%s", (_name, dx, dy, expected) => {
    expect(swipeIntent(dx, dy, true)).toBe(expected);
  });
});

describe("swipeDone", () => {
  const cases: [string, number, number, boolean][] = [
    ["not moved", 0, 300, false],
    ["short of a third", 99, 300, false],
    ["a third", 100, 300, true],
    ["all the way", 300, 300, true],
    ["a row with no width", 10, 0, false],
  ];
  test.each(cases)("%s", (_name, dx, width, expected) => {
    expect(swipeDone(dx, width)).toBe(expected);
  });
});
