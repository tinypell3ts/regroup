import { describe, expect, test } from "bun:test";
import { syncToken, type Keychain } from "./session-token";

function memory(saved: string | null): Keychain & { saves: string[]; value: () => string | null } {
  let value = saved;
  const saves: string[] = [];
  return {
    saves,
    value: () => value,
    get: async () => value,
    save: async (token) => {
      saves.push(token);
      value = token;
    },
    forget: async () => {
      value = null;
    },
  };
}

describe("syncToken", () => {
  test.each([
    ["nothing saved, no development token", null, undefined, undefined, []],
    ["a saved token, no development token", "saved", undefined, "saved", []],
    ["nothing saved, a development token", null, "dev", "dev", ["dev"]],
    ["the development token already saved", "dev", "dev", "dev", []],
    ["a different token saved", "old", "dev", "dev", ["dev"]],
  ])("%s", async (_, saved, devToken, expected, saves) => {
    const keychain = memory(saved);
    expect(await syncToken(keychain, devToken)).toBe(expected);
    expect(keychain.saves).toEqual(saves);
    expect(keychain.value()).toBe(expected ?? null);
  });
});
