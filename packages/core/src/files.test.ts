import { describe, expect, test } from "bun:test";
import { MAX_FILE_BYTES, MAX_SPACE_BYTES, fileKey, isFileHash, wontStore } from "./files";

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

describe("wontStore", () => {
  const MB = 1024 * 1024;
  test.each([
    ["a photo in an empty space", 0, 3 * MB, undefined],
    ["a file of exactly 25 MB", 0, MAX_FILE_BYTES, undefined],
    ["a file a byte over 25 MB", 0, MAX_FILE_BYTES + 1, "too_big"],
    ["a size that isn't whole", 0, 1.5, "too_big"],
    ["a negative size", 0, -1, "too_big"],
    ["filling the space exactly", MAX_SPACE_BYTES - 3 * MB, 3 * MB, undefined],
    ["a byte past the space's 2 GB", MAX_SPACE_BYTES - 3 * MB, 3 * MB + 1, "space_full"],
    ["anything in a full space", MAX_SPACE_BYTES, 1, "space_full"],
  ] as const)("%s", (_name, used, size, expected) => {
    expect(wontStore(used, size)).toBe(expected);
  });
});

test("a file's key is under its space, by its hash", () => {
  expect(fileKey("space-1", "a".repeat(64))).toBe(`spaces/space-1/files/${"a".repeat(64)}`);
});
