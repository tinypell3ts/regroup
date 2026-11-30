import {
  INVITE_MS,
  Redeem,
  bearerToken,
  inviteState,
  newInviteCode,
  normalizeInviteCode,
  tokenHash,
  type Invite,
  type Member,
  type Members,
  type Space,
  type Spaces,
} from "@regroup/core";
import { readJson, replies } from "./http";
import { handleFile } from "./files";
import { linkPreview } from "./links";
import { findSession } from "./sessions";

// Listing your spaces and who's in them, making invite codes and
// redeeming them, in D1, reading links for notes, and a space's files. Every request needs a
// session; only a member can invite to a space, read links in it or
// reach its files.

const INVITES_PATH = /^\/spaces\/([^/]+)\/invites$/;
const LINK_PREVIEW_PATH = /^\/spaces\/([^/]+)\/link-preview$/;
const FILE_PATH = /^\/spaces\/([^/]+)\/files\/([^/]+)$/;
const MEMBERS_PATH = /^\/spaces\/([^/]+)\/members$/;

export async function handleSpaces(request: Request, env: Env, path: string): Promise<Response> {
  const { preflight, reply, fail } = replies(request);
  if (preflight) return preflight;

  const token = bearerToken(request.headers.get("Authorization"));
  const now = Date.now();
  const session = token === undefined ? undefined : await findSession(env, token, now);
  if (session === undefined || session === "expired") return fail(401, "You're not signed in");
  const userId = session.user.id;

  if (path === "/spaces") {
    if (request.method !== "GET") return fail(405, "Use GET");
    const { results } = await env.DB.prepare(
      "SELECT s.id, s.name FROM space s JOIN member m ON m.space_id = s.id WHERE m.user_id = ? ORDER BY m.joined_at, s.id",
    )
      .bind(userId)
      .all<Space>();
    const spaces: Spaces = { spaces: results };
    return reply(200, spaces);
  }

  const membersOf = MEMBERS_PATH.exec(path)?.[1];
  if (membersOf !== undefined) {
    if (request.method !== "GET") return fail(405, "Use GET");
    if (!(await isMember(env, membersOf, userId))) return fail(404, "That space isn't one of yours");
    const { results } = await env.DB.prepare("SELECT u.id, u.email, u.name, u.photo_hash AS photoHash FROM member m JOIN user u ON u.id = m.user_id WHERE m.space_id = ? ORDER BY m.joined_at, u.id")
      .bind(membersOf)
      .all<Member>();
    const members: Members = { members: results };
    return reply(200, members);
  }

  const file = FILE_PATH.exec(path);
  if (file?.[1] !== undefined && file[2] !== undefined) {
    if (!(await isMember(env, file[1], userId))) return fail(404, "That space isn't one of yours");
    return handleFile(request, env, file[1], file[2], replies(request));
  }

  const linkSpaceId = LINK_PREVIEW_PATH.exec(path)?.[1];
  if (linkSpaceId !== undefined) {
    if (!(await isMember(env, linkSpaceId, userId))) return fail(404, "That space isn't one of yours");
    return linkPreview(request, env, userId, replies(request));
  }

  const spaceId = INVITES_PATH.exec(path)?.[1];
  if (spaceId !== undefined) {
    if (request.method !== "POST") return fail(405, "Use POST");
    if (!(await isMember(env, spaceId, userId))) return fail(404, "That space isn't one of yours");
    const code = newInviteCode();
    const invite: Invite = { code, expiresAt: now + INVITE_MS };
    await env.DB.prepare("INSERT INTO invite (code_hash, space_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
      .bind(await codeHash(code), spaceId, userId, now, invite.expiresAt)
      .run();
    return reply(201, invite);
  }

  if (path === "/invites/redeem") {
    if (request.method !== "POST") return fail(405, "Use POST");
    const parsed = Redeem.safeParse(await readJson(request));
    if (!parsed.success) return fail(400, "That doesn't look like an invite code");
    const hash = await codeHash(parsed.data.code);
    const invite = hash === undefined ? null : await env.DB.prepare(
      "SELECT i.space_id AS spaceId, s.name, i.expires_at AS expiresAt, i.used_at AS usedAt FROM invite i JOIN space s ON s.id = i.space_id WHERE i.code_hash = ?",
    )
      .bind(hash)
      .first<{ spaceId: string; name: string; expiresAt: number; usedAt: number | null }>();
    if (hash === undefined || invite === null) return fail(404, "We don't recognise that invite code");
    const state = inviteState(invite, now);
    if (state === "used") return fail(410, "That invite code has been used");
    if (state === "expired") return fail(410, "That invite code has expired");
    if (await isMember(env, invite.spaceId, userId)) return fail(409, "You're already in that space");

    // Taking the invite and joining happen together, and only if nobody
    // took it first.
    const [taken] = await env.DB.batch([
      env.DB.prepare("UPDATE invite SET used_by = ?, used_at = ? WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?").bind(userId, now, hash, now),
      env.DB.prepare(
        "INSERT INTO member (space_id, user_id, joined_at) SELECT space_id, used_by, used_at FROM invite WHERE code_hash = ? AND used_by = ? AND used_at = ? ON CONFLICT DO NOTHING",
      ).bind(hash, userId, now),
    ]);
    if (taken?.meta.changes !== 1) return fail(410, "That invite code has been used");
    const space: Space = { id: invite.spaceId, name: invite.name };
    return reply(200, space);
  }

  return fail(404, "Not found");
}

export async function isMember(env: Env, spaceId: string, userId: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 AS yes FROM member WHERE space_id = ? AND user_id = ?").bind(spaceId, userId).first();
  return row !== null;
}

// Codes are kept only as hashes, like session tokens; a typed code that
// can't be one has no hash.
async function codeHash(typed: string): Promise<string | undefined> {
  const code = normalizeInviteCode(typed);
  return code === undefined ? undefined : tokenHash(code);
}
