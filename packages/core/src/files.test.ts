import { describe, expect, test } from "bun:test";
import { MAX_FILE_BYTES, MAX_SPACE_BYTES, fileKey, isFileHash, isPhoto, previewSize, wontStore } from "./files";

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

describe("previewSize", () => {
  test.each([
    ["a landscape photo", 4032, 3024, { width: 480, height: 360 }],
    ["a portrait photo", 3024, 4032, { width: 360, height: 480 }],
    ["a square", 1000, 1000, { width: 480, height: 480 }],
    ["a small picture stays its size", 300, 200, { width: 300, height: 200 }],
    ["a long, thin screenshot keeps at least a pixel", 10000, 5, { width: 480, height: 1 }],
    ["nothing at all", 0, 0, { width: 1, height: 1 }],
  ])("%s", (_name, width, height, expected) => {
    expect(previewSize(width, height)).toEqual(expected);
  });
});

describe("isPhoto", () => {
  test.each([
    ["image/jpeg", true],
    ["image/heic", true],
    ["image/png", true],
    ["image/svg+xml", false],
    ["application/pdf", false],
    ["", false],
  ])("%s: %p", (mime, expected) => {
    expect(isPhoto(mime)).toBe(expected);
  });
});
