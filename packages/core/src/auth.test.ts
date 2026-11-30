import { describe, expect, test } from "bun:test";
import {
  Credentials,
  FAILURE_WINDOW_MS,
  MAX_FAILURES,
  PBKDF2_ROUNDS,
  RENEW_EVERY_MS,
  SESSION_MS,
  addFailure,
  bearerToken,
  checkSession,
  credentials,
  keyHash,
  newSession,
  newToken,
  normalizeEmail,
  RECHECK_EDITS_MS,
  recheckDue,
  tidyBefore,
  pbkdf2Sha256,
  sameText,
  signInLocked,
  stretchPassword,
  tokenHash,
  type Failures,
} from "./auth";
import { toBase64 } from "./bytes";

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

describe("pbkdf2Sha256", () => {
  // Published PBKDF2-HMAC-SHA256 test vectors (RFC 7914's companion set).
  test.each([
    [1, "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b"],
    [2, "ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43"],
    [4096, "c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a"],
  ])("%d rounds", async (rounds, expected) => {
    expect(hex(await pbkdf2Sha256("password", "salt", rounds))).toBe(expected);
  });
});

describe("stretchPassword", () => {
  test("salts with the email however it was typed", async () => {
    const a = await stretchPassword("correct horse", " Sam@Example.com ", 10);
    expect(hex(a)).toBe(hex(await pbkdf2Sha256("correct horse", "regroup:sam@example.com", 10)));
  });

  test("differs between accounts with the same password", async () => {
    const a = await stretchPassword("correct horse", "sam@example.com", 10);
    const b = await stretchPassword("correct horse", "alex@example.com", 10);
    expect(hex(a)).not.toBe(hex(b));
  });

  test(`uses ${PBKDF2_ROUNDS} rounds unless told otherwise`, async () => {
    const key = await stretchPassword("correct horse", "sam@example.com");
    expect(hex(key)).toBe(hex(await pbkdf2Sha256("correct horse", "regroup:sam@example.com", PBKDF2_ROUNDS)));
  });
});

describe("normalizeEmail", () => {
  test.each([
    ["sam@example.com", "sam@example.com"],
    ["  Sam@Example.COM\n", "sam@example.com"],
  ])("%j → %s", (given, expected) => expect(normalizeEmail(given)).toBe(expected));
});

describe("keyHash", () => {
  const key = new Uint8Array(32).fill(7);

  test("is the same for the same key and secret", async () => {
    expect(await keyHash(key, "pepper")).toBe(await keyHash(key, "pepper"));
  });

  test("changes with the secret", async () => {
    expect(await keyHash(key, "pepper")).not.toBe(await keyHash(key, "salt"));
  });

  test("is HMAC-SHA256", async () => {
    // RFC 4231 test case 2.
    const hash = await keyHash(new Uint8Array(new TextEncoder().encode("what do ya want for nothing?")), "Jefe");
    expect(hash).toBe("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
  });
});

describe("sameText", () => {
  test.each([
    ["abc", "abc", true],
    ["abc", "abd", false],
    ["abc", "ab", false],
    ["ab", "abc", false],
    ["", "", true],
    ["", "a", false],
  ])("%j and %j → %p", (a, b, expected) => expect(sameText(a, b)).toBe(expected));
});

describe("tokens", () => {
  test("a new token is 64 hex digits, different each time", () => {
    const a = newToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(newToken()).not.toBe(a);
  });

  test("the hash is SHA-256 of the token", async () => {
    expect(await tokenHash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  test.each([
    [`Bearer ${"a".repeat(64)}`, "a".repeat(64)],
    [`bearer ${"a".repeat(64)}`, undefined],
    [`Bearer ${"a".repeat(63)}`, undefined],
    [`Bearer ${"A".repeat(64)}`, undefined],
    [`Bearer ${"a".repeat(64)} `, undefined],
    [null, undefined],
  ])("bearerToken(%j) → %p", (header, expected) => expect(bearerToken(header)).toBe(expected));
});

describe("checkSession", () => {
  const start = 1_764_460_800_000;
  const session = newSession(start);

  test("lasts 90 days", () => expect(session).toEqual({ expiresAt: start + SESSION_MS, renewedAt: start }));

  test.each([
    ["just made", start, "valid"],
    ["used within a day", start + RENEW_EVERY_MS - 1, "valid"],
    ["used a day later", start + RENEW_EVERY_MS, "renew"],
    ["used a moment before it ends", start + SESSION_MS - 1, "renew"],
    ["used as it ends", start + SESSION_MS, "expired"],
    ["used after it ends", start + SESSION_MS + 1, "expired"],
  ] as const)("%s → %s", (_, now, expected) => expect(checkSession(session, now)).toBe(expected));
});

describe("guessing", () => {
  const start = 1_764_460_800_000;
  const after = (count: number): Failures => {
    let failures: Failures | undefined;
    for (let i = 0; i < count; i++) failures = addFailure(failures, start + i);
    if (failures === undefined) throw new Error("no failures");
    return failures;
  };

  test.each([
    ["no wrong passwords", undefined, start, false],
    ["one fewer than the limit", after(MAX_FAILURES - 1), start + 100, false],
    ["the limit", after(MAX_FAILURES), start + 100, true],
    ["the limit, just before the window ends", after(MAX_FAILURES), start + FAILURE_WINDOW_MS - 1, true],
    ["the limit, once the window ends", after(MAX_FAILURES), start + FAILURE_WINDOW_MS, false],
  ])("%s → locked %p", (_, failures, now, expected) => expect(signInLocked(failures, now)).toBe(expected));

  test("counting starts again once the window ends", () => {
    expect(addFailure(after(MAX_FAILURES), start + FAILURE_WINDOW_MS)).toEqual({ failures: 1, firstAt: start + FAILURE_WINDOW_MS });
  });

  test("counts within the window from its first failure", () => {
    expect(after(3)).toEqual({ failures: 3, firstAt: start });
  });
});

describe("Credentials", () => {
  const key = toBase64(new Uint8Array(32).fill(1));

  test.each([
    ["a stretched key", { email: " Sam@Example.com", key }, { email: "sam@example.com", key }],
    ["a short key", { email: "sam@example.com", key: toBase64(new Uint8Array(16)) }, undefined],
    ["a password instead of a key", { email: "sam@example.com", key: "hunter2" }, undefined],
    ["not an email", { email: "sam", key }, undefined],
    ["a missing key", { email: "sam@example.com" }, undefined],
  ])("%s", (_, given, expected) => expect(Credentials.safeParse(given).data).toEqual(expected));

  test("credentials() makes what the Worker accepts", async () => {
    const made = await credentials("Sam@Example.com", "correct horse", 10);
    expect(Credentials.parse(made)).toEqual(made);
    expect(made.email).toBe("sam@example.com");
  });
});

describe("recheckDue", () => {
  const checked = 1_764_460_800_000;
  test.each([
    ["just checked", checked, false],
    ["a moment before it's due", checked + RECHECK_EDITS_MS - 1, false],
    ["when it's due", checked + RECHECK_EDITS_MS, true],
    ["long after", checked + 10 * RECHECK_EDITS_MS, true],
  ])("%s → %p", (_, now, expected) => expect(recheckDue(checked, now)).toBe(expected));
});

describe("tidyBefore", () => {
  const now = 1_764_460_800_000;
  const cut = tidyBefore(now, 30 * 86_400_000);
  // Each row is deleted when its time is at or before the cut-off.
  const deleted = (at: number, by: number) => at <= by;
  test.each([
    ["a session that has expired", deleted(now - 1, cut.sessionsExpiredBy), true],
    ["a session expiring now", deleted(now, cut.sessionsExpiredBy), true],
    ["a session still live", deleted(now + 1, cut.sessionsExpiredBy), false],
    ["wrong passwords whose window has ended", deleted(now - FAILURE_WINDOW_MS, cut.failuresStartedBy), true],
    ["wrong passwords still counting", deleted(now - FAILURE_WINDOW_MS + 1, cut.failuresStartedBy), false],
    ["an invite that expired 31 days ago", deleted(now - 31 * 86_400_000, cut.invitesExpiredBy), true],
    ["an invite that expired a week ago", deleted(now - 7 * 86_400_000, cut.invitesExpiredBy), false],
  ])("%s → deleted %p", (_, isDeleted, expected) => expect(isDeleted).toBe(expected));
});
