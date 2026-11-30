import { describe, expect, test } from "bun:test";
import { backgroundOf, bootOf, parseTheme, type Theme } from "./theme";

describe("parseTheme", () => {
  const cases: [string, string | null, Theme][] = [
    ["nothing saved", null, { kind: "black" }],
    ["Black", JSON.stringify({ kind: "black" }), { kind: "black" }],
    ["White", JSON.stringify({ kind: "white" }), { kind: "white" }],
    ["a gradient", JSON.stringify({ kind: "gradient", from: 55, to: 15, dark: false }), { kind: "gradient", from: 55, to: 15, dark: false }],
    ["a gradient with a hue off the wheel", JSON.stringify({ kind: "gradient", from: 400, to: 15, dark: false }), { kind: "black" }],
    ["a theme this version doesn't know", JSON.stringify({ kind: "plaid" }), { kind: "black" }],
    ["something that isn't JSON", "{oops", { kind: "black" }],
  ];
  test.each(cases)("%s", (_name, raw, expected) => {
    expect(parseTheme(raw)).toEqual(expected);
  });
});

test("the window behind the page is the page's own colour", () => {
  expect(backgroundOf({ kind: "black" })).toBe("#08090a");
  expect(backgroundOf({ kind: "white" })).toBe("#fcfcfd");
  expect(backgroundOf({ kind: "gradient", from: 55, to: 15, dark: false })).toMatch(/^#[0-9a-f]{6}$/);
});

describe("bootOf", () => {
  test("Black is dark, White isn't, and neither sets colours", () => {
    expect(bootOf({ kind: "black" })).toEqual({ dark: true, gradient: false, vars: {} });
    expect(bootOf({ kind: "white" })).toEqual({ dark: false, gradient: false, vars: {} });
  });

  test("a gradient washes the window, light or dark, with its colours", () => {
    const light = bootOf({ kind: "gradient", from: 55, to: 15, dark: false });
    expect([light.dark, light.gradient]).toEqual([false, true]);
    expect(light.vars["--app-gradient"]).toContain("oklch(0.93 0.045 55)");
    expect(bootOf({ kind: "gradient", from: 55, to: 15, dark: true }).dark).toBe(true);
  });
});
