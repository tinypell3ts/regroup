// What every JSON endpoint shares: CORS for the app's own pages, replies
// and errors as JSON, and reading a small body.

// The app's own pages: tauri://localhost on macOS, http://tauri.localhost
// on Android and Windows, and Vite's while developing.
const APP_ORIGINS = new Set(["tauri://localhost", "http://tauri.localhost", "http://localhost:1420"]);

// Far more than any request the app sends: the longest is a link, of up
// to 2048 characters, to read.
const MAX_BODY = 4096;

export type Replies = {
  /** The CORS headers for this request's origin, for replies that aren't JSON. */
  cors: Record<string, string>;
  /** The answer to a CORS preflight, if this request is one. */
  preflight: Response | undefined;
  reply(status: number, body?: unknown): Response;
  fail(status: number, message: string): Response;
};

export function replies(request: Request): Replies {
  const origin = request.headers.get("Origin");
  const cors: Record<string, string> =
    origin !== null && APP_ORIGINS.has(origin)
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        }
      : { Vary: "Origin" };
  const reply = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { ...cors, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    });
  return {
    cors,
    preflight: request.method === "OPTIONS" ? new Response(null, { status: 204, headers: cors }) : undefined,
    reply,
    fail: (status, message) => reply(status, { error: message }),
  };
}

/** The body as JSON, or undefined if it's too large or not JSON. */
export async function readJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return undefined;
  const text = await request.text();
  if (text.length > MAX_BODY) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
