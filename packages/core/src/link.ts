import { z } from "zod";

// Links on notes: telling a web address from other text, which addresses
// the Worker may fetch, and reading a page's title and picture from its
// <head>. Pure, so the app and the Worker agree and every rule is tested.

export const MAX_URL = 2048;
const MAX_TITLE = 300;
// Real tags are short; reading a huge one's attributes would be slow.
const MAX_TAG = 4096;
/** Only the start of a page is read: its <head> is nearly always well inside this. */
export const MAX_PAGE_CHARS = 256 * 1024;

export const LinkPreviewRequest = z.object({ url: z.string().max(MAX_URL) });
export type LinkPreviewRequest = z.infer<typeof LinkPreviewRequest>;

export const LinkPreview = z.object({ title: z.string().max(MAX_TITLE).nullable(), image: z.string().max(MAX_URL).nullable() });
export type LinkPreview = z.infer<typeof LinkPreview>;

/**
 * The web address in pasted or shared text, if the text is one and
 * nothing else: http or https, or a bare www. address, which is read as
 * https.
 */
export function linkIn(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed === "" || trimmed.length > MAX_URL || /\s/.test(trimmed)) return undefined;
  const withScheme = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  // A host with no dot is a word with a colon after it, not a site.
  if (!url.hostname.includes(".")) return undefined;
  return url.href;
}

/**
 * Whether the Worker may fetch an address: http or https on the usual
 * ports, with no password in it, to a public site rather than this
 * machine or a private network.
 */
export function mayFetch(address: string): boolean {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username !== "" || url.password !== "") return false;
  if (url.port !== "" && url.port !== "80" && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  if (host.startsWith("[")) return false;
  if (host === "localhost" || /\.(localhost|local|internal|home\.arpa)$/.test(host) || !host.includes(".")) return false;
  const ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    const isPrivate = a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || a >= 224;
    if (isPrivate) return false;
  }
  return true;
}

/**
 * A page's title and picture, from what it says about itself for sharing
 * (Open Graph, then Twitter's tags), else its <title>. The picture's
 * address is made whole against the page's, and only an https one is
 * kept, since the app only shows those.
 */
export function readPreview(html: string, pageUrl: string): LinkPreview {
  let head = html.slice(0, MAX_PAGE_CHARS);
  const end = head.search(/<\/head\s*>/i);
  if (end >= 0) head = head.slice(0, end);

  const tags = new Map<string, string>();
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    if (tag.length > MAX_TAG) continue;
    const attributes = attributesOf(tag);
    const key = (attributes.get("property") ?? attributes.get("name") ?? "").toLowerCase();
    const content = attributes.get("content");
    if (key && content !== undefined && !tags.has(key)) tags.set(key, content);
  }
  let imageLink: string | undefined;
  for (const tag of head.match(/<link\b[^>]*>/gi) ?? []) {
    if (tag.length > MAX_TAG) continue;
    const attributes = attributesOf(tag);
    if (attributes.get("rel")?.toLowerCase() === "image_src") imageLink ??= attributes.get("href");
  }

  const titleTag = /<title\b[^>]*>([^<]*)<\/title\s*>/i.exec(head)?.[1];
  const title = [tags.get("og:title"), tags.get("twitter:title"), titleTag].map((t) => (t === undefined ? "" : clean(t))).find((t) => t !== "");
  const image = [tags.get("og:image:secure_url"), tags.get("og:image"), tags.get("og:image:url"), tags.get("twitter:image"), tags.get("twitter:image:src"), imageLink]
    .map((raw) => (raw === undefined ? undefined : httpsAddress(decode(raw).trim(), pageUrl)))
    .find((address) => address !== undefined);

  return { title: title ? cut(title, MAX_TITLE) : null, image: image ?? null };
}

// A tag's attributes, by lower-case name; a quoted value may hold anything but its quote.
function attributesOf(tag: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
    const name = match[1]?.toLowerCase();
    if (name && !attributes.has(name)) attributes.set(name, match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attributes;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// Turns &amp;, &#39;, &#x27; and the like back into their characters.
function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,6});/gi, (whole, entity: string) => {
    if (entity.startsWith("#")) {
      const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED[entity.toLowerCase()] ?? whole;
  });
}

const clean = (text: string): string => decode(text).replace(/\s+/g, " ").trim();

const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

function httpsAddress(raw: string, base: string): string | undefined {
  if (raw === "") return undefined;
  try {
    const url = new URL(raw, base);
    return url.protocol === "https:" && url.href.length <= MAX_URL ? url.href : undefined;
  } catch {
    return undefined;
  }
}
