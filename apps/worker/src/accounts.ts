import {
  Credentials,
  DEFAULT_SPACE_NAME,
  SignUp,
  addFailure,
  bearerToken,
  fromBase64,
  keyHash,
  sameText,
  signInLocked,
  signupKeyMatches,
  uuidv7,
  type Failures,
  type User,
} from "@regroup/core";
import { readJson, replies } from "./http";
import { endSession, findSession, startSession } from "./sessions";

// Signing up (which makes the account's first space), in and out, and
// checking a session, all in D1. The device
// has already done the slow part of hashing the password, so nothing
// here comes near the free plan's CPU limit per request.

export async function handleAccounts(request: Request, env: Env, path: string): Promise<Response> {
  const { preflight, reply, fail } = replies(request);
  if (preflight) return preflight;

  if (!env.AUTH_PEPPER || env.AUTH_PEPPER.length < 32) return fail(500, "Accounts aren't working right now: try again later");
  const now = Date.now();

  if (path === "/auth/sign-up" || path === "/auth/sign-in") {
    if (request.method !== "POST") return fail(405, "Use POST");
    const body = await readJson(request);
    const signingUp = path === "/auth/sign-up" ? SignUp.safeParse(body) : undefined;
    const parsed = signingUp ?? Credentials.safeParse(body);
    if (!parsed.success) return fail(400, "That doesn't look like an email address");
    const { email, key } = parsed.data;
    const hash = await keyHash(new Uint8Array(fromBase64(key)), env.AUTH_PEPPER);

    if (signingUp?.data) {
      // Only people given the sign-up key can make an account.
      if (!env.SIGNUP_KEY) return fail(403, "Sign-ups are closed for now");
      if (!signupKeyMatches(signingUp.data.signupKey, env.SIGNUP_KEY)) return fail(403, "That sign-up code doesn't work");
      const user: User = { id: uuidv7(now), email };
      const spaceId = uuidv7(now);
      const spaceName = signingUp.data.spaceName ?? DEFAULT_SPACE_NAME;
      // The account and its first space are made together; if the email
      // is taken, the new user row isn't there, so neither is the space.
      const [inserted] = await env.DB.batch([
        env.DB.prepare("INSERT INTO user (id, email, key_hash, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING").bind(user.id, email, hash, now),
        env.DB.prepare("INSERT INTO space (id, name, created_at) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM user WHERE id = ?)").bind(spaceId, spaceName, now, user.id),
        env.DB.prepare("INSERT INTO member (space_id, user_id, joined_at) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM user WHERE id = ?)").bind(
          spaceId,
          user.id,
          now,
          user.id,
        ),
      ]);
      if (inserted?.meta.changes !== 1) return fail(409, "That email already has an account");
      return reply(201, await startSession(env, user, now));
    }

    const failures = await env.DB.prepare("SELECT failures, first_at AS firstAt FROM sign_in_failure WHERE email = ?").bind(email).first<Failures>();
    if (signInLocked(failures ?? undefined, now)) return fail(429, "Too many wrong passwords: try again in 15 minutes");
    const found = await env.DB.prepare("SELECT id, email, key_hash AS keyHash FROM user WHERE email = ?").bind(email).first<User & { keyHash: string }>();
    if (found === null || !sameText(hash, found.keyHash)) {
      const next = addFailure(failures ?? undefined, now);
      await env.DB.prepare(
        "INSERT INTO sign_in_failure (email, failures, first_at) VALUES (?1, ?2, ?3) ON CONFLICT (email) DO UPDATE SET failures = ?2, first_at = ?3",
      )
        .bind(email, next.failures, next.firstAt)
        .run();
      // The same answer for an unknown email as for a wrong password.
      return fail(401, "Wrong email or password");
    }
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sign_in_failure WHERE email = ?").bind(email),
      env.DB.prepare("DELETE FROM session WHERE user_id = ? AND expires_at <= ?").bind(found.id, now),
    ]);
    return reply(200, await startSession(env, { id: found.id, email: found.email }, now));
  }

  if (path === "/auth/session" || path === "/auth/sign-out") {
    const expected = path === "/auth/session" ? "GET" : "POST";
    if (request.method !== expected) return fail(405, `Use ${expected}`);
    const token = bearerToken(request.headers.get("Authorization"));
    if (token === undefined) return fail(401, "You're not signed in");

    if (path === "/auth/sign-out") {
      await endSession(env, token);
      return reply(204);
    }

    const session = await findSession(env, token, now);
    if (session === "expired") return fail(401, "You've been signed out: sign in again");
    if (session === undefined) return fail(401, "You're not signed in");
    return reply(200, session);
  }

  return fail(404, "Not found");
}
