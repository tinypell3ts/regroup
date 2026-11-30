import { fileKey, isFileHash, wontStore } from "@regroup/core";
import type { Replies } from "./http";

// A space's files, in R2, for its members only. Each is stored by the
// SHA-256 hash of its content, which R2 itself checks as it stores it, so
// the bytes stream through without the Worker reading them. D1 keeps each
// file's size, to hold a space to its cap.

export async function handleFile(request: Request, env: Env, spaceId: string, hash: string, { reply, fail, cors }: Replies): Promise<Response> {
  if (!isFileHash(hash)) return fail(404, "There's no such file");
  const stored = await env.DB.prepare("SELECT size FROM file WHERE space_id = ? AND hash = ?").bind(spaceId, hash).first<{ size: number }>();

  if (request.method === "GET") {
    const object = stored === null ? null : await env.FILES.get(fileKey(spaceId, hash));
    if (object === null) return fail(404, "There's no such file");
    return new Response(object.body, { headers: { ...cors, "Content-Type": "application/octet-stream", "Content-Length": String(object.size) } });
  }

  if (request.method !== "PUT") return fail(405, "Use GET or PUT");
  const length = request.headers.get("Content-Length");
  if (request.body === null || length === null) return fail(411, "Send the file's length");
  // Stored already: the same file is kept once.
  if (stored !== null) {
    await request.body.cancel();
    return reply(200);
  }
  const used = await env.DB.prepare("SELECT COALESCE(SUM(size), 0) AS used FROM file WHERE space_id = ?").bind(spaceId).first<{ used: number }>();
  const refusal = wontStore(used?.used ?? 0, Number(length));
  if (refusal !== undefined) {
    await request.body.cancel();
    return refusal === "too_big" ? fail(413, "That file is too big: files can be up to 25 MB") : fail(507, "This space is full: it holds up to 2 GB of files");
  }
  try {
    await env.FILES.put(fileKey(spaceId, hash), request.body, { sha256: hash });
  } catch {
    // The content didn't match its hash, or didn't all arrive.
    return fail(400, "That file didn't arrive whole. Try again.");
  }
  await env.DB.prepare("INSERT INTO file (space_id, hash, size, stored_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .bind(spaceId, hash, Number(length), Date.now())
    .run();
  return reply(201);
}
