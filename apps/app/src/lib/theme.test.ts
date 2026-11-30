import { describe, expect, test } from "bun:test";
import { bootOf, parseTheme, type Theme } from "./theme";

describe("parseTheme", () => {
  const cases: [string, string | null, Theme][] = [
    ["nothing saved", null, { kind: "black" }],
    ["Black", JSON.stringify({ kind: "black" }), { kind: "black" }],
    ["White", JSON.stringify({ kind: "white" }), { kind: "white" }],
    ["a theme this version doesn't know", JSON.stringify({ kind: "plaid" }), { kind: "black" }],
    ["something that isn't JSON", "{oops", { kind: "black" }],
  ];
  test.each(cases)("%s", (_name, raw, expected) => {
    expect(parseTheme(raw)).toEqual(expected);
  });
});

describe("bootOf", () => {
  test("Black is dark, White isn't", () => {
    expect(bootOf({ kind: "black" }).dark).toBe(true);
    expect(bootOf({ kind: "white" }).dark).toBe(false);
  });
});
