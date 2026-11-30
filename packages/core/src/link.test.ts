import { describe, expect, test } from "bun:test";
import { MAX_PAGE_CHARS, Shared, fromShared, linkIn, mayFetch, readPreview } from "./link";

describe("linkIn", () => {
  const cases: [string, string | undefined][] = [
    ["https://example.com/venue", "https://example.com/venue"],
    ["  https://example.com/venue\n", "https://example.com/venue"],
    ["http://example.com", "http://example.com/"],
    ["www.example.com/cake", "https://www.example.com/cake"],
    ["https://example.com/a b", undefined],
    ["Look at https://example.com", undefined],
    ["example.com", undefined],
    ["note: something", undefined],
    ["ftp://example.com/file", undefined],
    ["javascript:alert(1)", undefined],
    ["https://localhost:3000", undefined],
    ["", undefined],
    [`https://example.com/${"a".repeat(2100)}`, undefined],
  ];
  test.each(cases)("%p is %p", (text, expected) => {
    expect(linkIn(text)).toBe(expected);
  });
});

describe("mayFetch", () => {
  const cases: [string, boolean][] = [
    ["https://example.com/venue", true],
    ["http://example.com/", true],
    ["https://example.com:443/", true],
    ["https://example.com:8443/", false],
    ["https://user:pass@example.com/", false],
    ["file:///etc/passwd", false],
    ["https://localhost/", false],
    ["https://printer.local/", false],
    ["https://router.home.arpa/", false],
    ["https://intranet/", false],
    ["https://127.0.0.1/", false],
    ["https://2130706433/", false],
    ["https://10.0.0.1/", false],
    ["https://172.16.5.4/", false],
    ["https://172.32.0.1/", true],
    ["https://192.168.1.1/", false],
    ["https://169.254.169.254/latest/meta-data", false],
    ["https://100.64.0.1/", false],
    ["https://8.8.8.8/", true],
    ["https://[::1]/", false],
    ["not a url", false],
  ];
  test.each(cases)("%p: %p", (address, expected) => {
    expect(mayFetch(address)).toBe(expected);
  });
});

describe("readPreview", () => {
  const page = "https://venues.example.com/barn/";
  const cases: [string, string, { title: string | null; image: string | null }][] = [
    [
      "Open Graph first",
      `<head><title>Barn | Venues</title><meta property="og:title" content="The Old Barn"><meta property="og:image" content="https://cdn.example.com/barn.jpg"></head>`,
      { title: "The Old Barn", image: "https://cdn.example.com/barn.jpg" },
    ],
    ["the page's title when it says nothing else", "<head><title>\n  Lakeside Hall \n</title></head>", { title: "Lakeside Hall", image: null }],
    [
      "Twitter's tags when there's no Open Graph",
      `<meta name="twitter:title" content="Cake ideas"><meta name="twitter:image" content="https://pics.example.com/cake.png">`,
      { title: "Cake ideas", image: "https://pics.example.com/cake.png" },
    ],
    ["attributes in any order, single quotes", `<meta content='Flowers' property='og:title'>`, { title: "Flowers", image: null }],
    ["names in any case", `<META PROPERTY="OG:TITLE" CONTENT="Shout">`, { title: "Shout", image: null }],
    ["entities decoded", `<meta property="og:title" content="Tom &amp; Jo&#39;s &quot;Barn&quot; &#x2014; hire">`, { title: `Tom & Jo's "Barn" — hire`, image: null }],
    ["a relative picture made whole", `<meta property="og:image" content="/img/barn.jpg">`, { title: null, image: "https://venues.example.com/img/barn.jpg" }],
    ["a protocol-relative picture", `<meta property="og:image" content="//cdn.example.com/a.jpg">`, { title: null, image: "https://cdn.example.com/a.jpg" }],
    ["an http picture dropped for the next one", `<meta property="og:image" content="http://plain.example.com/a.jpg"><meta name="twitter:image" content="https://safe.example.com/b.jpg">`, { title: null, image: "https://safe.example.com/b.jpg" }],
    ["a javascript picture dropped", `<meta property="og:image" content="javascript:alert(1)">`, { title: null, image: null }],
    ["a link rel=image_src", `<link rel="image_src" href="https://cdn.example.com/c.jpg">`, { title: null, image: "https://cdn.example.com/c.jpg" }],
    ["the first of each tag wins", `<meta property="og:title" content="First"><meta property="og:title" content="Second">`, { title: "First", image: null }],
    ["an empty title skipped", `<meta property="og:title" content="  "><title>Fallback</title>`, { title: "Fallback", image: null }],
    ["nothing read after </head>", `<head><title>Head</title></head><body><meta property="og:title" content="Body"></body>`, { title: "Head", image: null }],
    ["nothing at all", "<p>Hello</p>", { title: null, image: null }],
  ];
  test.each(cases)("%s", (_name, html, expected) => {
    expect(readPreview(html, page)).toEqual(expected);
  });

  test("a long title is cut short", () => {
    const { title } = readPreview(`<title>${"word ".repeat(200)}</title>`, page);
    expect(title?.length).toBeLessThanOrEqual(300);
    expect(title?.endsWith("…")).toBe(true);
  });

  test("only the start of a huge page is read", () => {
    const { title } = readPreview(`${" ".repeat(MAX_PAGE_CHARS)}<title>Too late</title>`, page);
    expect(title).toBeNull();
  });

  test("a huge tag is skipped quickly", () => {
    const started = performance.now();
    const { title } = readPreview(`<meta ${"a".repeat(200_000)}><title>Fine</title>`, page);
    expect(title).toBe("Fine");
    expect(performance.now() - started).toBeLessThan(200);
  });
});

describe("fromShared", () => {
  const cases: [string, string, string | null, { url: string | null; title: string | null; words: string | null }][] = [
    ["a link alone", "https://example.com/barn", null, { url: "https://example.com/barn", title: null, words: null }],
    ["a link with its page's title", "https://example.com/barn", "The Old Barn", { url: "https://example.com/barn", title: "The Old Barn", words: null }],
    ["a link inside a few words", "Look at this venue https://example.com/barn.", null, { url: "https://example.com/barn", title: "Look at this venue", words: null }],
    ["a link in brackets", "(https://example.com/cake)", null, { url: "https://example.com/cake", title: null, words: null }],
    ["a link with a long passage", `https://example.com/a ${"word ".repeat(40)}`, null, { url: "https://example.com/a", title: null, words: "word ".repeat(40).trim() }],
    ["text with no link", "Ask Sam about the band\nand the DJ", null, { url: null, title: "Ask Sam about the band", words: "Ask Sam about the band\nand the DJ" }],
    ["one short line, the title alone", "Ask Sam about the band", null, { url: null, title: "Ask Sam about the band", words: null }],
    ["one long line, cut short as the title and kept whole as words", "word ".repeat(40).trim(), null, { url: null, title: `${"word ".repeat(24).trim()}…`, words: "word ".repeat(40).trim() }],
    ["text with a subject", "Lemon and elderflower", "Cake", { url: null, title: "Cake", words: "Lemon and elderflower" }],
    ["nothing", "   ", null, { url: null, title: null, words: null }],
  ];
  test.each(cases)("%s", (_name, text, subject, expected) => {
    expect(fromShared({ text, subject, files: [] })).toEqual({ ...expected, files: [] });
  });

  test("photos shared alone make a note of just them, titled by the subject if any", () => {
    const photo = { path: "/cache/shared/1/IMG_1.jpg", name: "IMG_1.jpg", mime: "image/jpeg", size: 2_000_000, tooBig: false };
    expect(fromShared(Shared.parse({ text: "", subject: null, files: [photo] }))).toEqual({ url: null, title: null, words: null, files: [photo] });
    expect(fromShared(Shared.parse({ text: "", subject: "Barn", files: [photo] })).title).toBe("Barn");
  });

  test("a share from before files still reads, with none", () => {
    expect(Shared.parse({ text: "https://example.com/", subject: null }).files).toEqual([]);
  });
});
