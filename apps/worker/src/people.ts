import { MAX_PHOTO_BYTES, Profile, bearerToken, isFileHash, photoKey } from "@regroup/core";
import { readJson, replies } from "./http";
import { findSession } from "./sessions";

// Your own name and photo, and other people's photos. A photo is returned
// only to someone who shares a space with its owner, and only while it's
// still theirs. A photo nobody has any more is cleared from R2 straight
// away.

const MY_PHOTO_PATH = /^\/me\/photo\/([^/]+)$/;
const PERSON_PHOTO_PATH = /^\/people\/([^/]+)\/photo\/([^/]+)$/;

export async function handlePeople(request: Request, env: Env, path: string): Promise<Response> {
  const { preflight, reply, fail, cors } = replies(request);
  if (preflight) return preflight;

  const token = bearerToken(request.headers.get("Authorization"));
  const session = token === undefined ? undefined : await findSession(env, token, Date.now());
  if (session === undefined || session === "expired") return fail(401, "You're not signed in");
  const userId = session.user.id;

  if (path === "/me/profile") {
    if (request.method !== "PUT") return fail(405, "Use PUT");
    const parsed = Profile.safeParse(await readJson(request));
    if (!parsed.success) return fail(400, "Names can be up to 60 characters");
    await env.DB.prepare("UPDATE user SET name = ? WHERE id = ?").bind(parsed.data.name, userId).run();
    return reply(200);
  }

  if (path === "/me/photo") {
    if (request.method !== "DELETE") return fail(405, "Use DELETE");
    await replacePhoto(env, userId, null);
    return reply(200);
  }

  const mine = MY_PHOTO_PATH.exec(path)?.[1];
  if (mine !== undefined) {
    if (request.method !== "PUT") return fail(405, "Use PUT");
    if (!isFileHash(mine)) return fail(404, "Not found");
    const length = request.headers.get("Content-Length");
    if (request.body === null || length === null) return fail(411, "Send the photo's length");
    if (Number(length) > MAX_PHOTO_BYTES) {
      await request.body.cancel();
      return fail(413, "That photo is too big");
    }
    try {
      await env.FILES.put(photoKey(mine), request.body, { sha256: mine });
    } catch {
      return fail(400, "That photo didn't arrive whole. Try again.");
    }
    await replacePhoto(env, userId, mine);
    return reply(201);
  }

  const person = PERSON_PHOTO_PATH.exec(path);
  if (person?.[1] !== undefined && person[2] !== undefined) {
    if (request.method !== "GET") return fail(405, "Use GET");
    const [, ownerId, hash] = person;
    const theirs = await env.DB.prepare(
      "SELECT 1 AS yes FROM user u JOIN member theirs ON theirs.user_id = u.id JOIN member mine ON mine.space_id = theirs.space_id WHERE u.id = ? AND u.photo_hash = ? AND mine.user_id = ?",
    )
      .bind(ownerId, hash, userId)
      .first();
    const object = theirs === null ? null : await env.FILES.get(photoKey(hash));
    if (object === null) return fail(404, "There's no such photo");
    return new Response(object.body, { headers: { ...cors, "Content-Type": "image/jpeg", "Content-Length": String(object.size) } });
  }

  return fail(404, "Not found");
}

// Makes `hash` (or none) the user's photo, then clears the one it
// replaces if nobody else has the same one.
async function replacePhoto(env: Env, userId: string, hash: string | null): Promise<void> {
  const before = await env.DB.prepare("SELECT photo_hash AS hash FROM user WHERE id = ?").bind(userId).first<{ hash: string | null }>();
  await env.DB.prepare("UPDATE user SET photo_hash = ? WHERE id = ?").bind(hash, userId).run();
  const old = before?.hash;
  if (!old || old === hash) return;
  const stillWanted = await env.DB.prepare("SELECT 1 AS yes FROM user WHERE photo_hash = ?").bind(old).first();
  if (stillWanted === null) await env.FILES.delete(photoKey(old));
}
