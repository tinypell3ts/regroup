import { describe, expect, test } from "bun:test";
import { isFileHash } from "./files";

describe("isFileHash", () => {
  test.each([
    ["a".repeat(64), true],
    ["0123456789abcdef".repeat(4), true],
    ["A".repeat(64), false],
    ["a".repeat(63), false],
    ["g".repeat(64), false],
    ["../".repeat(22), false],
    ["", false],
  ])("%p is %p", (text, expected) => {
    expect(isFileHash(text)).toBe(expected);
  });
});
