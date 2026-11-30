import { describe, expect, test } from "bun:test";
import { MAX_FILE_BYTES, MAX_SPACE_BYTES, fileKey, filesToClear, isFileHash, isPhoto, previewSize, wantedFiles, wontStore } from "./files";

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

describe("wantedFiles", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
  const use = (hash: string, over: Partial<{ previewHash: string | null; deletedAt: string | null; noteDeletedAt: string | null }> = {}) => ({
    fileHash: hash.repeat(64),
    previewHash: null,
    deletedAt: null,
    noteDeletedAt: null,
    ...over,
  });
  test.each([
    ["a file on a live note", [use("a")], ["a"]],
    ["its preview too", [use("a", { previewHash: "b".repeat(64) })], ["a", "b"]],
    ["taken off a note a week ago", [use("a", { deletedAt: daysAgo(7) })], ["a"]],
    ["taken off a note 31 days ago", [use("a", { deletedAt: daysAgo(31) })], []],
    ["on a note in the Bin for a week", [use("a", { noteDeletedAt: daysAgo(7) })], ["a"]],
    ["on a note in the Bin for 31 days", [use("a", { noteDeletedAt: daysAgo(31) })], []],
    ["long gone from one note, still on another", [use("a", { deletedAt: daysAgo(90) }), use("a")], ["a"]],
    ["something that isn't a hash", [{ fileHash: "../secret", previewHash: null, deletedAt: null, noteDeletedAt: null }], []],
  ] as const)("%s", (_name, uses, expected) => {
    expect([...wantedFiles(uses, now)].map((h) => h[0])).toEqual(expected.map((h) => h));
  });
});

describe("filesToClear", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const day = 86_400_000;
  test("clears only files nothing wants, stored long enough ago", () => {
    const stored = [
      { hash: "wanted", storedAt: now - 90 * day },
      { hash: "old-and-unwanted", storedAt: now - 31 * day },
      { hash: "new-and-unwanted", storedAt: now - day },
    ];
    expect(filesToClear(stored, new Set(["wanted"]), now)).toEqual(["old-and-unwanted"]);
  });
});
