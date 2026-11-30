import { describe, expect, test } from "bun:test";
import { contrast, hexOf, hueBetween, paletteOf, varsOf, type Oklch } from "./theme-colours";
import { PRESETS } from "./theme";

// Everything text sits on: the gradient's two ends, the page, and the surfaces.
const grounds = (p: ReturnType<typeof paletteOf>): [string, Oklch][] => [
  ["the gradient's start", p.stops[0]],
  ["the gradient's end", p.stops[1]],
  ["the page", p.tokens.canvas],
  ["cards", p.tokens["surface-1"]],
  ["muted surfaces", p.tokens["surface-2"]],
  ["hovered surfaces", p.tokens["surface-3"]],
];

function checkReadable(from: number, to: number, dark: boolean): string[] {
  const p = paletteOf(from, to, dark);
  const failures: string[] = [];
  for (const [where, ground] of grounds(p)) {
    for (const [what, ink, needs] of [
      ["text", p.tokens.ink, 4.5],
      ["muted text", p.tokens["ink-muted"], 4.5],
      ["secondary text", p.tokens["ink-subtle"], 3],
    ] as const) {
      const ratio = contrast(ink, ground);
      if (ratio < needs) failures.push(`${what} on ${where}: ${ratio.toFixed(2)}`);
    }
  }
  const onAccent = contrast(p.tokens["on-accent"], p.tokens["accent-ink"]);
  if (onAccent < 4.5) failures.push(`a button's text: ${onAccent.toFixed(2)}`);
  return failures;
}

describe("hueBetween", () => {
  test.each([
    [0, 100, 0.5, 50],
    [350, 10, 0.5, 0],
    [10, 350, 0.5, 0],
    [300, 255, 1, 255],
    [55, 15, 0, 55],
    [170, 340, 0.5, 255],
  ])("%p to %p, %p of the way: %p", (from, to, t, expected) => {
    expect(hueBetween(from, to, t)).toBe(expected);
  });
});

describe("hexOf", () => {
  test.each([
    [{ l: 0, c: 0, h: 0 }, "#000000"],
    [{ l: 1, c: 0, h: 0 }, "#ffffff"],
    [{ l: 0.6279, c: 0.2577, h: 29.23 }, "#ff0000"],
  ])("%p is %s", (colour, hex) => {
    expect(hexOf(colour)).toBe(hex);
  });
});

describe("contrast", () => {
  test("black on white is 21 to 1, and a colour on itself 1", () => {
    expect(contrast({ l: 0, c: 0, h: 0 }, { l: 1, c: 0, h: 0 })).toBeCloseTo(21, 0);
    expect(contrast({ l: 0.5, c: 0.1, h: 30 }, { l: 0.5, c: 0.1, h: 30 })).toBe(1);
  });
});

describe("every ready-made theme reads well", () => {
  for (const preset of PRESETS) {
    for (const dark of [false, true]) {
      test(`${preset.name}${dark ? ", dark" : ""}`, () => {
        expect(checkReadable(preset.from, preset.to, dark)).toEqual([]);
      });
    }
  }
});

describe("any two hues read well", () => {
  for (const dark of [false, true]) {
    test(dark ? "dark" : "light", () => {
      const failures: string[] = [];
      for (let from = 0; from < 360; from += 15) {
        for (let to = 0; to < 360; to += 45) failures.push(...checkReadable(from, to, dark).map((f) => `${from}→${to}: ${f}`));
      }
      expect(failures).toEqual([]);
    });
  }
});

test("a theme sets its colours and its gradient", () => {
  const vars = varsOf(paletteOf(30, 330, false));
  expect(vars["--app-gradient"]).toBe("linear-gradient(135deg, oklch(0.93 0.045 30), oklch(0.93 0.045 330))");
  expect(vars["--ink"]).toBe("oklch(0.24 0.02 30)");
  expect(Object.keys(vars)).toHaveLength(13);
});
