import { describe, expect, test } from "bun:test";
import { stepsLine } from "./startup";

describe("stepsLine", () => {
  test.each([
    [[], ""],
    [[["script", 312]], "script 312"],
    [
      [
        ["script", 312],
        ["session", 340],
        ["fully drawn", 520],
      ],
      "script 312, session 340, fully drawn 520",
    ],
  ] as const)("%j → %s", (list, expected) => {
    expect(stepsLine(list)).toBe(expected);
  });
});
