import { describe, expect, test } from "bun:test";
import { fromBase64, toBase64 } from "./bytes";

describe("base64", () => {
  test.each([
    ["no bytes", new Uint8Array([])],
    ["every byte value", Uint8Array.from({ length: 256 }, (_, i) => i)],
    ["more than one chunk", Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) % 256)],
  ])("round trips %s", (_, bytes) => {
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });

  test("matches the standard encoding", () => {
    expect(toBase64(new TextEncoder().encode("Paint hall"))).toBe(Buffer.from("Paint hall").toString("base64"));
  });
});
