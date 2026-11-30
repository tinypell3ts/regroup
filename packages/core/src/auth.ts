import { z } from "zod";
import { toBase64 } from "./bytes";

// Accounts: the rules the device and the Worker share. Hashing a
// password properly takes far more CPU than the Workers free plan allows
// a request, so the device does the slow part (stretching) and the
// Worker keeps only a quick keyed hash of the result. The password itself
// never leaves the device.

export const PBKDF2_ROUNDS = 600_000;
export const KEY_BYTES = 32;
const SALT_PREFIX = "regroup:";

export const SESSION_MS = 90 * 24 * 60 * 60 * 1000;
// A session in use is renewed at most this often, so checking one isn't
// a write every time.
export const RENEW_EVERY_MS = 24 * 60 * 60 * 1000;

export const MAX_FAILURES = 10;
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;

/** The same email however it was typed: no surrounding spaces, lower case. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const Email = z.string().max(320).transform(normalizeEmail).pipe(z.email().max(254));

/** PBKDF2 with SHA-256, the key `KEY_BYTES` long. */
export async function pbkdf2Sha256(password: string, salt: string, rounds: number): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: rounds },
    material,
    KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

/**
 * What the device sends instead of the password. Salted with the email,
 * so the same password makes a different key for every account, and the
 * device can work it out again without asking the server for a salt.
 */
export function stretchPassword(password: string, email: string, rounds = PBKDF2_ROUNDS): Promise<Uint8Array<ArrayBuffer>> {
  return pbkdf2Sha256(password, SALT_PREFIX + normalizeEmail(email), rounds);
}

/** The Worker's quick hash of a stretched key: HMAC-SHA256 under its own secret. */
export async function keyHash(key: Uint8Array<ArrayBuffer>, pepper: string): Promise<string> {
  const secret = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(new Uint8Array(await crypto.subtle.sign("HMAC", secret, key)));
}

/** Compares in constant time, so the time taken doesn't reveal how much of a guess was right. */
export function sameText(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i % y.length] ?? 0);
  return diff === 0;
}

/** A new session token: 32 random bytes as hex, given to the device once. */
export function newToken(random: Uint8Array = crypto.getRandomValues(new Uint8Array(32))): string {
  return toHex(random);
}

/** What the server keeps of a token, so a copy of its database holds no usable sessions. */
export async function tokenHash(token: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
}

export type SessionTimes = { expiresAt: number; renewedAt: number };

export function newSession(now: number): SessionTimes {
  return { expiresAt: now + SESSION_MS, renewedAt: now };
}

/** Whether a session can be used at `now`, and whether to renew it while it is. */
export function checkSession(session: SessionTimes, now: number): "expired" | "renew" | "valid" {
  if (now >= session.expiresAt) return "expired";
  return now - session.renewedAt >= RENEW_EVERY_MS ? "renew" : "valid";
}

// An open sync connection is checked again (its session still live, its
// user still a member) before it's trusted with an edit, if it was last
// checked longer ago than this; every connection is swept this often too.
export const RECHECK_EDITS_MS = 30 * 1000;
export const RECHECK_ALL_MS = 5 * 60 * 1000;

/** Whether a connection last checked at `checkedAt` must be checked again before an edit. */
export function recheckDue(checkedAt: number, now: number): boolean {
  return now - checkedAt >= RECHECK_EDITS_MS;
}

/** Wrong passwords for one email: how many, since when. */
export type Failures = { failures: number; firstAt: number };

/** Whether signing in to an email is refused for now, after too many wrong passwords. */
export function signInLocked(failures: Failures | undefined, now: number): boolean {
  return failures !== undefined && now - failures.firstAt < FAILURE_WINDOW_MS && failures.failures >= MAX_FAILURES;
}

/**
 * What the daily tidy-up deletes from D1, by time: sessions that have
 * expired, counts of wrong passwords whose window has ended, and invites
 * that expired long enough ago (`keepInvitesMs`).
 */
export function tidyBefore(now: number, keepInvitesMs: number): { sessionsExpiredBy: number; failuresStartedBy: number; invitesExpiredBy: number } {
  return { sessionsExpiredBy: now, failuresStartedBy: now - FAILURE_WINDOW_MS, invitesExpiredBy: now - keepInvitesMs };
}

/** The count after one more wrong password: a new window starts once the last has ended. */
export function addFailure(failures: Failures | undefined, now: number): Failures {
  if (failures === undefined || now - failures.firstAt >= FAILURE_WINDOW_MS) return { failures: 1, firstAt: now };
  return { failures: failures.failures + 1, firstAt: failures.firstAt };
}

// What goes over HTTP, both ways.

// 32 bytes as base64 is 43 characters and one "=".
const Key = z.string().regex(/^[A-Za-z0-9+/]{43}=$/, "not a stretched key");

/** Signing up or in: the email, and the stretched key as base64. */
export const Credentials = z.object({ email: Email, key: Key });
export type Credentials = z.infer<typeof Credentials>;

export async function credentials(email: string, password: string, rounds = PBKDF2_ROUNDS): Promise<Credentials> {
  return { email: normalizeEmail(email), key: toBase64(await stretchPassword(password, email, rounds)) };
}

export const User = z.object({ id: z.string(), email: z.string() });
export type User = z.infer<typeof User>;

export const SignedIn = z.object({ token: z.string(), user: User });
export type SignedIn = z.infer<typeof SignedIn>;

export const SessionInfo = z.object({ user: User, expiresAt: z.int() });
export type SessionInfo = z.infer<typeof SessionInfo>;

/** The token from an `Authorization: Bearer` header, if it's one we could have issued. */
export function bearerToken(header: string | null): string | undefined {
  return /^Bearer ([0-9a-f]{64})$/.exec(header ?? "")?.[1];
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
