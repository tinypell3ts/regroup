import { LinkPreviewRequest, MAX_PAGE_CHARS, mayFetch, readPreview, type LinkPreview } from "@regroup/core";
import { readJson, type Replies } from "./http";

// Reading a link's page for its card: its title and picture's address,
// for a member of the space, so many a minute each. The page is fetched
// once, its start read and the rest dropped, and nothing is kept.

const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;
// Says what's asking, without saying who for.
const USER_AGENT = "Mozilla/5.0 (compatible; RegroupLinkPreview/1.0)";
const NOTHING: LinkPreview = { title: null, image: null };

export async function linkPreview(request: Request, env: Env, userId: string, { reply, fail }: Replies): Promise<Response> {
  if (request.method !== "POST") return fail(405, "Use POST");
  const { success } = await env.LINK_LIMIT.limit({ key: userId });
  if (!success) return fail(429, "Give it a minute and try again");
  const parsed = LinkPreviewRequest.safeParse(await readJson(request));
  if (!parsed.success || !mayFetch(parsed.data.url)) return fail(400, "That link can't be read");
  const page = await fetchPage(parsed.data.url);
  // A page that can't be read, or won't say, leaves the note with its address.
  return reply(200, page ? readPreview(page.html, page.url) : NOTHING);
}

// Follows a few redirects, checking each address, and reads the start of
// an HTML page. Undefined for anything else, or anything slow.
async function fetchPage(address: string): Promise<{ html: string; url: string } | undefined> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = address;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!mayFetch(url)) return undefined;
      const response = await fetch(url, { redirect: "manual", signal, headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" } });
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        const location = response.headers.get("Location");
        if (!location) return undefined;
        url = new URL(location, url).href;
        continue;
      }
      if (!response.ok || !(response.headers.get("Content-Type") ?? "").includes("html") || !response.body) {
        await response.body?.cancel();
        return undefined;
      }
      return { html: await readStart(response.body), url };
    }
  } catch {
    // Timed out, refused, or not a page.
  }
  return undefined;
}

// The first part of a page as text, then stops reading.
async function readStart(body: ReadableStream<Uint8Array>): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  while (html.length < MAX_PAGE_CHARS) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return html;
}
