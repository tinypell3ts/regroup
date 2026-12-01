import { describe, expect, test } from "bun:test";
import { INVITE_MS, SignUp, firstProjectId, inviteState, newInviteCode, normalizeInviteCode, signupKeyMatches } from "./spaces";
import { toBase64 } from "./bytes";

describe("newInviteCode", () => {
  test("is two groups of five from Crockford's base 32", () => {
    for (let i = 0; i < 50; i++) expect(newInviteCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
  });

  test("maps each byte to a character", () => {
    expect(newInviteCode(new Uint8Array([0, 1, 9, 10, 17, 18, 31, 32, 255, 200]))).toBe("019AH-JZ0Z8");
  });

  test("differs each time", () => expect(newInviteCode()).not.toBe(newInviteCode()));

  test("refuses too few random bytes", () => expect(() => newInviteCode(new Uint8Array(9))).toThrow(RangeError));
});

describe("normalizeInviteCode", () => {
  test.each([
    ["as shown", "019AH-JZ0Z8", "019AHJZ0Z8"],
    ["lower case, no dash", "019ahjz0z8", "019AHJZ0Z8"],
    ["with spaces", " 019AH JZ0Z8 ", "019AHJZ0Z8"],
    ["O, I and L for 0 and 1", "oI9AH-JZ0Z8", "019AHJZ0Z8"],
    ["l for 1", "0l9AH-JZ0Z8", "019AHJZ0Z8"],
    ["too short", "019AH-JZ0Z", undefined],
    ["too long", "019AH-JZ0Z88", undefined],
    ["a U", "019AH-JZ0ZU", undefined],
    ["punctuation", "019AH-JZ0Z!", undefined],
    ["empty", "", undefined],
  ])("%s", (_, typed, expected) => expect(normalizeInviteCode(typed)).toBe(expected));

  test("every new code reads back as itself", () => {
    for (let i = 0; i < 50; i++) {
      const code = newInviteCode();
      expect(normalizeInviteCode(code)).toBe(code.replace("-", ""));
    }
  });
});

describe("inviteState", () => {
  const made = 1_764_460_800_000;
  const invite = { expiresAt: made + INVITE_MS, usedAt: null };

  test.each([
    ["just made", invite, made, "usable"],
    ["a moment before it expires", invite, made + INVITE_MS - 1, "usable"],
    ["as it expires", invite, made + INVITE_MS, "expired"],
    ["a week and a day later", invite, made + INVITE_MS + 86_400_000, "expired"],
    ["used", { ...invite, usedAt: made + 1 }, made + 2, "used"],
    ["used, and since expired", { ...invite, usedAt: made + 1 }, made + INVITE_MS, "used"],
  ] as const)("%s → %s", (_, given, now, expected) => expect(inviteState(given, now)).toBe(expected));
});

describe("SignUp", () => {
  const key = toBase64(new Uint8Array(32));

  test.each([
    ["no space name", { email: "sam@example.com", key, signupKey: "K" }, { email: "sam@example.com", key, signupKey: "K" }],
    ["a space name, trimmed", { email: "sam@example.com", key, signupKey: "K", spaceName: "  Us " }, { email: "sam@example.com", key, signupKey: "K", spaceName: "Us" }],
    ["a blank space name", { email: "sam@example.com", key, signupKey: "K", spaceName: "  " }, undefined],
    ["a space name too long", { email: "sam@example.com", key, signupKey: "K", spaceName: "x".repeat(61) }, undefined],
    ["no sign-up key", { email: "sam@example.com", key }, undefined],
    ["a sign-up key too long", { email: "sam@example.com", key, signupKey: "K".repeat(41) }, undefined],
  ])("%s", (_, given, expected) => expect(SignUp.safeParse(given).data).toEqual(expected));
});

describe("signupKeyMatches", () => {
  test.each([
    ["the key as shown", "019AH-JZ0Z8", "019AH-JZ0Z8", true],
    ["typed loosely", " 019ahjz0z8 ", "019AH-JZ0Z8", true],
    ["O and I for 0 and 1", "oI9AH-JZ0Z8", "019AH-JZ0Z8", true],
    ["a different key", "019AH-JZ0Z9", "019AH-JZ0Z8", false],
    ["no key set on the server", "019AH-JZ0Z8", undefined, false],
    ["a server key that isn't a code", "019AH-JZ0Z8", "", false],
    ["nothing typed", "", "019AH-JZ0Z8", false],
    ["something that isn't a code", "hello", "019AH-JZ0Z8", false],
  ])("%s → %p", (_, typed, expected, matches) => expect(signupKeyMatches(typed, expected)).toBe(matches));
});

describe("firstProjectId", () => {
  const space = "01a22b7d-3293-73c7-b22d-fcfc427968d7";
  test("is a UUIDv7 with the space's time, the same each time", async () => {
    const id = await firstProjectId(space);
    expect(id).toMatch(/^01a22b7d-3293-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await firstProjectId(space)).toBe(id);
    expect(id).not.toBe(space);
  });

  test("differs from space to space", async () => {
    expect(await firstProjectId(space)).not.toBe(await firstProjectId("01a22b7d-3293-73c7-b22d-fcfc427968d8"));
  });

  test("refuses what isn't a space id", async () => {
    await expect(firstProjectId("not an id")).rejects.toThrow();
  });
});
