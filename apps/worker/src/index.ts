import { SUBPROTOCOL, tokenHash } from "@regroup/core";
import { handleAccounts } from "./accounts";
import { replies } from "./http";
import { findSession } from "./sessions";
import { SESSION_HEADER, SPACE_ID_HEADER, USER_ID_HEADER } from "./space";
import { handlePeople } from "./people";
import { handleSpaces, isMember } from "./spaces";
import { tidy } from "./tidy";

export { Space } from "./space";

// The Worker handles accounts and spaces itself. For sync, it checks the
// session (renewing it if it's due) and that its user is a member of the
// space, then hands the WebSocket to that space's Durable Object.

const SYNC_PATH = /^\/spaces\/([^/]+)\/sync$/;
const FILE_PATH = /^\/spaces\/[^/]+\/files\//;

// Every answer, except the WebSocket handshake itself, says: use HTTPS
// from now on, don't guess content types, and don't keep a copy.
const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

export default {
  async fetch(request, env): Promise<Response> {
    const response = await route(request, env);
    if (response.status === 101) return response;
    const secured = new Response(response.body, response);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) secured.headers.set(name, value);
    return secured;
  },
  async scheduled(_controller, env): Promise<void> {
    await tidy(env);
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  // Tokens and keys only ever travel encrypted: plain HTTP is refused,
  // except from this computer to wrangler dev.
  if (url.protocol === "http:" && url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    return new Response("Use HTTPS", { status: 403 });
  }
  const path = url.pathname;
  if (request.method !== "OPTIONS" && !(await withinLimit(request, env, path))) {
    const response = replies(request).fail(429, "Give it a minute and try again");
    response.headers.set("Retry-After", "60");
    return response;
  }
  if (path.startsWith("/auth/")) return handleAccounts(request, env, path);

  const spaceId = SYNC_PATH.exec(path)?.[1];
  if (spaceId === undefined) {
    if (path === "/spaces" || path.startsWith("/spaces/") || path.startsWith("/invites/")) return handleSpaces(request, env, path);
    if (path.startsWith("/me/") || path.startsWith("/people/")) return handlePeople(request, env, path);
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
  if (access === "signed_out") return new Response("Unauthorized", { status: 401 });
  if (access === "not_member") return new Response("Forbidden", { status: 403 });

  // The object learns which space it is, and whose session the
  // connection is, from the Worker, never from the device, so these
  // headers are set here whatever the request carried.
  const headers = new Headers(request.headers);
  headers.set(SPACE_ID_HEADER, spaceId);
  headers.set(USER_ID_HEADER, access.userId);
  headers.set(SESSION_HEADER, await tokenHash(token));
  return env.SPACE.getByName(spaceId).fetch(new Request(request, { headers }));
}

// Each IP address gets so many requests a minute: fewest for signing up
// (where the sign-up key could be guessed), then signing in, then the
// rest, and most for files, since a new device fetches every photo's
// preview at once.
async function withinLimit(request: Request, env: Env, path: string): Promise<boolean> {
  const limiter =
    path === "/auth/sign-up" ? env.SIGNUP_LIMIT : path === "/auth/sign-in" ? env.SIGNIN_LIMIT : FILE_PATH.test(path) ? env.FILE_LIMIT : env.REQUEST_LIMIT;
  const { success } = await limiter.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  return success;
}

/** Whether a token may sync a space: a live session whose user is a member. */
async function mayConnect(env: Env, spaceId: string, token: string): Promise<{ userId: string } | "signed_out" | "not_member"> {
  const session = await findSession(env, token, Date.now());
  if (session === undefined || session === "expired") return "signed_out";
  return (await isMember(env, spaceId, session.user.id)) ? { userId: session.user.id } : "not_member";
}
