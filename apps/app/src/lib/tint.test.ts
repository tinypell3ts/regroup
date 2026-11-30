import { expect, test } from "bun:test";
import { contrast } from "./theme-colours";
import { hueOf } from "./tint";

test("an id always gets the same hue, and different ids spread round the wheel", () => {
  expect(hueOf("0193f6c2-7a1e-7c3d-9f00-000000000001")).toBe(hueOf("0193f6c2-7a1e-7c3d-9f00-000000000001"));
  const hues = new Set(Array.from({ length: 50 }, (_, i) => Math.floor(hueOf(`user-${i}`) / 30)));
  expect(hues.size).toBeGreaterThan(8);
});

test("white letters read on every tint", () => {
  for (let h = 0; h < 360; h += 10) expect(contrast({ l: 1, c: 0, h: 0 }, { l: 0.52, c: 0.13, h })).toBeGreaterThanOrEqual(4.5);
});
