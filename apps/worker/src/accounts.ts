import {
  Credentials,
  addFailure,
  bearerToken,
  checkSession,
  fromBase64,
  keyHash,
  newSession,
  newToken,
  sameText,
  signInLocked,
  tokenHash,
  uuidv7,
  type Failures,
  type SessionInfo,
  type SignedIn,
  type User,
} from "@regroup/core";

// Signing up, in and out, and checking a session, all in D1. The device
// has already done the slow part of hashing the password, so nothing
// here comes near the free plan's CPU limit per request.

// The app's own pages: tauri://localhost on macOS, http://tauri.localhost
// on Android and Windows, and Vite's while developing.
const APP_ORIGINS = new Set(["tauri://localhost", "http://tauri.localhost", "http://localhost:1420"]);

// Far more than an email and a key.
const MAX_BODY = 2048;

export async function handleAccounts(request: Request, env: Env, path: string): Promise<Response> {
  const origin = request.headers.get("Origin");
  const cors: Record<string, string> =
    origin !== null && APP_ORIGINS.has(origin)
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Allow-Methods": "GET, POST",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        }
      : { Vary: "Origin" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  const reply = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { ...cors, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    });
  const fail = (status: number, message: string) => reply(status, { error: message });

  if (!env.AUTH_PEPPER || env.AUTH_PEPPER.length < 32) return fail(500, "The server isn't set up for accounts");
  const now = Date.now();

  if (path === "/auth/sign-up" || path === "/auth/sign-in") {
    if (request.method !== "POST") return fail(405, "Use POST");
    const body = await readJson(request);
    const parsed = Credentials.safeParse(body);
    if (!parsed.success) return fail(400, "Expected an email and a stretched key");
    const { email, key } = parsed.data;
    const hash = await keyHash(new Uint8Array(fromBase64(key)), env.AUTH_PEPPER);

    if (path === "/auth/sign-up") {
      const user: User = { id: uuidv7(now), email };
      const inserted = await env.DB.prepare("INSERT INTO user (id, email, key_hash, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING")
        .bind(user.id, email, hash, now)
        .run();
      if (inserted.meta.changes === 0) return fail(409, "That email already has an account");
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
    if (token === undefined) return fail(401, "Not signed in");
    const tokenKey = await tokenHash(token);

    if (path === "/auth/sign-out") {
      await env.DB.prepare("DELETE FROM session WHERE token_hash = ?").bind(tokenKey).run();
      return reply(204);
    }

    const session = await env.DB.prepare(
      "SELECT u.id, u.email, s.expires_at AS expiresAt, s.renewed_at AS renewedAt FROM session s JOIN user u ON u.id = s.user_id WHERE s.token_hash = ?",
    )
      .bind(tokenKey)
      .first<User & { expiresAt: number; renewedAt: number }>();
    if (session === null) return fail(401, "Not signed in");
    const state = checkSession(session, now);
    if (state === "expired") {
      await env.DB.prepare("DELETE FROM session WHERE token_hash = ?").bind(tokenKey).run();
      return fail(401, "The session has expired: sign in again");
    }
    let expiresAt = session.expiresAt;
    if (state === "renew") {
      const renewed = newSession(now);
      await env.DB.prepare("UPDATE session SET expires_at = ?, renewed_at = ? WHERE token_hash = ?").bind(renewed.expiresAt, renewed.renewedAt, tokenKey).run();
      expiresAt = renewed.expiresAt;
    }
    const info: SessionInfo = { user: { id: session.id, email: session.email }, expiresAt };
    return reply(200, info);
  }

  return fail(404, "Not found");
}

async function startSession(env: Env, user: User, now: number): Promise<SignedIn> {
  const token = newToken();
  const times = newSession(now);
  await env.DB.prepare("INSERT INTO session (token_hash, user_id, created_at, expires_at, renewed_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await tokenHash(token), user.id, now, times.expiresAt, times.renewedAt)
    .run();
  return { token, user };
}

// The body as JSON, or undefined if it's too large or not JSON.
async function readJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return undefined;
  const text = await request.text();
  if (text.length > MAX_BODY) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
