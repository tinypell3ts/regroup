import { SUBPROTOCOL } from "@regroup/core";
import { handleAccounts } from "./accounts";
import { handleSpaces } from "./spaces";

export { Space } from "./space";

// The Worker handles accounts itself, and for sync only checks who's
// asking and which space they want, then hands the WebSocket to that
// space's Durable Object.

const SYNC_PATH = /^\/spaces\/([^/]+)\/sync$/;

export default {
  async fetch(request, env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/auth/")) return handleAccounts(request, env, path);

    const spaceId = SYNC_PATH.exec(path)?.[1];
    if (spaceId === undefined) {
      if (path === "/spaces" || path.startsWith("/spaces/") || path.startsWith("/invites/")) return handleSpaces(request, env, path);
      return new Response("Not found", { status: 404 });
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }

    // A browser's WebSocket can't set an Authorization header, so the
    // token travels as the second subprotocol, after ours.
    const [protocol, token] = (request.headers.get("Sec-WebSocket-Protocol") ?? "").split(",").map((p) => p.trim());
    if (protocol !== SUBPROTOCOL || !tokenMatches(token, env.DEV_TOKEN)) {
      return new Response("Unauthorized", { status: 401 });
    }
    // Until spaces exist, there's only the one.
    if (spaceId !== env.DEV_SPACE_ID) return new Response("Not found", { status: 404 });

    return env.SPACE.getByName(spaceId).fetch(request);
  },
} satisfies ExportedHandler<Env>;

// Compared in constant time, so the time taken doesn't reveal how much of
// a guess was right.
function tokenMatches(given: string | undefined, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
}
