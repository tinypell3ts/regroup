import { KEEP_INVITES_MS, fileKey, filesToClear, tidyBefore } from "@regroup/core";

// Once a day: deletes what D1 no longer needs, so its tables don't grow
// for ever (expired sessions, counts of wrong passwords whose window has
// ended, and invites that expired a month ago), and clears from R2 the
// files no space wants any more, so they stop counting towards its cap.
export async function tidy(env: Env, now = Date.now()): Promise<void> {
  const cut = tidyBefore(now, KEEP_INVITES_MS);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM session WHERE expires_at <= ?").bind(cut.sessionsExpiredBy),
    env.DB.prepare("DELETE FROM sign_in_failure WHERE first_at <= ?").bind(cut.failuresStartedBy),
    env.DB.prepare("DELETE FROM invite WHERE expires_at <= ?").bind(cut.invitesExpiredBy),
  ]);
  await clearFiles(env, now);
}

// Each space with files says which it still wants; the rest, stored long
// enough ago, are removed from R2 and D1. A space that can't say (one with
// no history) keeps everything.
async function clearFiles(env: Env, now: number): Promise<void> {
  const { results } = await env.DB.prepare("SELECT space_id, hash, stored_at FROM file").all<{ space_id: string; hash: string; stored_at: number }>();
  const bySpace = new Map<string, typeof results>();
  for (const file of results) bySpace.set(file.space_id, [...(bySpace.get(file.space_id) ?? []), file]);
  for (const [spaceId, files] of bySpace) {
    const wanted = await env.SPACE.getByName(spaceId).wantedFiles(now);
    if (wanted === undefined) continue;
    const clear = filesToClear(
      files.map((f) => ({ hash: f.hash, storedAt: f.stored_at })),
      new Set(wanted),
      now,
    );
    for (const hash of clear) {
      await env.FILES.delete(fileKey(spaceId, hash));
      await env.DB.prepare("DELETE FROM file WHERE space_id = ? AND hash = ?").bind(spaceId, hash).run();
    }
  }
}
