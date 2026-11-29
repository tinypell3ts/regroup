import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { uuidv7 } from "./id";

const isV7 = (id: string) => z.uuid({ version: "v7" }).safeParse(id).success;

describe("uuidv7", () => {
  test("makes a valid version 7 UUID", () => {
    expect(isV7(uuidv7())).toBe(true);
  });

  test("puts the time in the first 48 bits", () => {
    const id = uuidv7(1_764_460_800_000, new Uint8Array(10));
    expect(id).toBe("019ad20f-2800-7000-8000-000000000000");
    expect(Number.parseInt(id.replace(/-/g, "").slice(0, 12), 16)).toBe(1_764_460_800_000);
  });

  test("keeps the version and variant bits whatever the random bytes", () => {
    const id = uuidv7(1_764_460_800_000, new Uint8Array(10).fill(0xff));
    expect(id).toBe("019ad20f-2800-7fff-bfff-ffffffffffff");
    expect(isV7(id)).toBe(true);
  });

  test("ids made later sort later", () => {
    const ids = [3000, 1000, 2000].map((t) => uuidv7(1_764_460_800_000 + t));
    expect([...ids].sort()).toEqual([ids[1], ids[2], ids[0]] as string[]);
  });

  test("two ids made in the same millisecond differ", () => {
    expect(uuidv7(1000)).not.toBe(uuidv7(1000));
  });

  test("refuses too few random bytes", () => {
    expect(() => uuidv7(1000, new Uint8Array(4))).toThrow(RangeError);
  });
});
