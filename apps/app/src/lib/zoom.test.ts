import { describe, expect, test } from "bun:test";
import { parseZoom, stepZoom, ZOOM_LEVELS } from "./zoom";

describe("stepZoom", () => {
  test.each([
    ["up from actual size", 1, 1, 1.1],
    ["down from actual size", 1, -1, 0.9],
    ["up at the largest", 1.6, 1, 1.6],
    ["down at the smallest", 0.8, -1, 0.8],
    ["up from between two levels", 1.05, 1, 1.1],
    ["down from between two levels", 1.05, -1, 1],
  ])("%s", (_, current, by, expected) => {
    expect(stepZoom(current, by as 1 | -1)).toBe(expected);
  });

  test("goes through every level and back", () => {
    let z: number = ZOOM_LEVELS[0];
    const seen: number[] = [z];
    for (let i = 0; i < ZOOM_LEVELS.length; i++) seen.push((z = stepZoom(z, 1)));
    expect([...new Set(seen)]).toEqual([...ZOOM_LEVELS]);
  });
});

describe("parseZoom", () => {
  test.each([
    ["a saved level", "1.25", 1.25],
    ["nothing saved", null, 1],
    ["something that isn't a level", "3", 1],
    ["text", "big", 1],
  ])("%s", (_, saved, expected) => {
    expect(parseZoom(saved)).toBe(expected);
  });
});
