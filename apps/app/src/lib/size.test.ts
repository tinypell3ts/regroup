import { expect, test } from "bun:test";
import { sizeOf } from "./size";

test.each([
  [0, "0 bytes"],
  [900, "900 bytes"],
  [1024, "1 KB"],
  [820 * 1024, "820 KB"],
  [2.44 * 1024 * 1024, "2.4 MB"],
  [25 * 1024 * 1024, "25 MB"],
])("%p bytes is %p", (bytes, expected) => {
  expect(sizeOf(bytes)).toBe(expected);
});
