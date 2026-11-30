import { checkSession, newSession, newToken, tokenHash, type SessionInfo, type SignedIn, type User } from "@regroup/core";

// Sessions in D1, kept only as the SHA-256 of their tokens.

export async function startSession(env: Env, user: User, now: number): Promise<SignedIn> {
  const token = newToken();
  const times = newSession(now);
  await env.DB.prepare("INSERT INTO session (token_hash, user_id, created_at, expires_at, renewed_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await tokenHash(token), user.id, now, times.expiresAt, times.renewedAt)
    .run();
  return { token, user };
}

/**
 * Whose session a token is, renewing it if it's due: "expired" for one
 * that has run out (which is then deleted), undefined for one that
 * doesn't exist.
 */
export async function findSession(env: Env, token: string, now: number): Promise<SessionInfo | "expired" | undefined> {
  const tokenKey = await tokenHash(token);
  const session = await env.DB.prepare(
    "SELECT u.id, u.email, s.expires_at AS expiresAt, s.renewed_at AS renewedAt FROM session s JOIN user u ON u.id = s.user_id WHERE s.token_hash = ?",
  )
    .bind(tokenKey)
    .first<User & { expiresAt: number; renewedAt: number }>();
  if (session === null) return undefined;
  const state = checkSession(session, now);
  if (state === "expired") {
    await endSession(env, token);
    return "expired";
  }
  let expiresAt = session.expiresAt;
  if (state === "renew") {
    const renewed = newSession(now);
    await env.DB.prepare("UPDATE session SET expires_at = ?, renewed_at = ? WHERE token_hash = ?").bind(renewed.expiresAt, renewed.renewedAt, tokenKey).run();
    expiresAt = renewed.expiresAt;
  }
  return { user: { id: session.id, email: session.email }, expiresAt };
}

export async function endSession(env: Env, token: string): Promise<void> {
  await env.DB.prepare("DELETE FROM session WHERE token_hash = ?").bind(await tokenHash(token)).run();
}
