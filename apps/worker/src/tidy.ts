import { KEEP_INVITES_MS, tidyBefore } from "@regroup/core";

// Once a day: deletes what D1 no longer needs, so its tables don't grow
// for ever. Expired sessions, counts of wrong passwords whose window has
// ended (kept for any email anyone tried), and invites that expired a
// month ago.
export async function tidy(env: Env, now = Date.now()): Promise<void> {
  const cut = tidyBefore(now, KEEP_INVITES_MS);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM session WHERE expires_at <= ?").bind(cut.sessionsExpiredBy),
    env.DB.prepare("DELETE FROM sign_in_failure WHERE first_at <= ?").bind(cut.failuresStartedBy),
    env.DB.prepare("DELETE FROM invite WHERE expires_at <= ?").bind(cut.invitesExpiredBy),
  ]);
}
