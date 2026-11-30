import { SUBPROTOCOL } from "@regroup/core";
import { handleAccounts } from "./accounts";
import { replies } from "./http";
import { findSession } from "./sessions";
import { SPACE_ID_HEADER } from "./space";
import { handleSpaces, isMember } from "./spaces";

export { Space } from "./space";

// The Worker handles accounts and spaces itself. For sync, it checks the
// session (renewing it if it's due) and that its user is a member of the
// space, then hands the WebSocket to that space's Durable Object.

const SYNC_PATH = /^\/spaces\/([^/]+)\/sync$/;

export default {
  async fetch(request, env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (request.method !== "OPTIONS" && !(await withinLimit(request, env, path))) {
      const response = replies(request).fail(429, "Too many requests: try again in a minute");
      response.headers.set("Retry-After", "60");
      return response;
    }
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
    if (protocol !== SUBPROTOCOL || !token) return new Response("Unauthorized", { status: 401 });
    const access = await mayConnect(env, spaceId, token);
    if (access !== "ok") return new Response(access === "signed_out" ? "Unauthorized" : "Forbidden", { status: access === "signed_out" ? 401 : 403 });

    // The object learns which space it is from the Worker, never from the
    // device, so the header is set here whatever the request carried.
    const headers = new Headers(request.headers);
    headers.set(SPACE_ID_HEADER, spaceId);
    return env.SPACE.getByName(spaceId).fetch(new Request(request, { headers }));
  },
} satisfies ExportedHandler<Env>;

// Each IP address gets so many requests a minute: fewest for signing up
// (where the sign-up key could be guessed), then signing in, then the rest.
async function withinLimit(request: Request, env: Env, path: string): Promise<boolean> {
  const limiter = path === "/auth/sign-up" ? env.SIGNUP_LIMIT : path === "/auth/sign-in" ? env.SIGNIN_LIMIT : env.REQUEST_LIMIT;
  const { success } = await limiter.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  return success;
}

/**
 * Whether a token may sync a space: a live session whose user is a member.
 * Until the app signs in, the development token also reaches the one
 * development space, and nothing else, wherever DEV_TOKEN is set.
 */
async function mayConnect(env: Env, spaceId: string, token: string): Promise<"ok" | "signed_out" | "not_member"> {
  if (spaceId === env.DEV_SPACE_ID && tokenMatches(token, env.DEV_TOKEN)) return "ok";
  const session = await findSession(env, token, Date.now());
  if (session === undefined || session === "expired") return "signed_out";
  return (await isMember(env, spaceId, session.user.id)) ? "ok" : "not_member";
}

// Compared in constant time, so the time taken doesn't reveal how much of
// a guess was right.
function tokenMatches(given: string | undefined, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
}
