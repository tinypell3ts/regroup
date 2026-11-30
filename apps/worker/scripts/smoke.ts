// Checks the running Worker end to end: start `bun run dev` first, then
// `bun run smoke`. Talks to it as two devices would, over real
// WebSockets, and exits non-zero if any check fails. It signs up a few
// test accounts, each with a space of its own, so it never touches anyone
// else's; SYNC_URL picks the Worker (wrangler dev by default).
import {
  SCHEMA_VERSION,
  SUBPROTOCOL,
  Invite,
  LinkPreview,
  Members,
  MAX_DOC_BYTES,
  RECHECK_EDITS_MS,
  SessionInfo,
  SignedIn,
  Space,
  Spaces,
  credentials,
  hlc,
  toBase64,
  parseServerMessage,
  type Change,
  type ClientMessage,
  type ServerMessage,
} from "@regroup/core";
import * as Y from "yjs";
import { HTTP_BASE, SYNC_BASE, testAccount } from "./test-account";

// Two devices of one test account, in its own space.
const tester = await testAccount("Smoke test");
const { token, spaceId } = tester;

class Device {
  private readonly inbox: (ServerMessage | "pong")[] = [];
  private wake: (() => void) | undefined;
  /** The code the server closed the connection with, once it has. */
  closedWith: number | undefined;

  private constructor(private readonly ws: WebSocket) {
    ws.addEventListener("message", (event) => {
      const text = String(event.data);
      const message = text === "pong" ? "pong" : parseServerMessage(text);
      if (message) this.inbox.push(message);
      this.wake?.();
    });
    ws.addEventListener("close", (event) => {
      this.closedWith = event.code;
      this.wake?.();
    });
  }

  /** A connected device, or undefined if the server refused the connection. */
  static open(withToken: string, space = spaceId): Promise<Device | undefined> {
    const ws = new WebSocket(`${SYNC_BASE}/spaces/${space}/sync`, [SUBPROTOCOL, withToken]);
    return new Promise((resolve) => {
      ws.addEventListener("open", () => resolve(new Device(ws)));
      ws.addEventListener("error", () => resolve(undefined));
    });
  }

  send(message: ClientMessage | "ping" | string): void {
    this.ws.send(typeof message === "string" ? message : JSON.stringify(message));
  }

  /** The next message that matches, or undefined if none arrives in time. */
  async next<T extends ServerMessage | "pong">(matches: (m: ServerMessage | "pong") => m is T, ms = 2000): Promise<T | undefined> {
    const deadline = Date.now() + ms;
    for (;;) {
      const i = this.inbox.findIndex(matches);
      if (i >= 0) return this.inbox.splice(i, 1)[0] as T;
      const left = deadline - Date.now();
      if (left <= 0) return undefined;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
        setTimeout(resolve, left);
      });
    }
  }

  close(): void {
    this.ws.close();
  }
}

const is =
  <K extends ServerMessage["type"]>(type: K) =>
  (m: ServerMessage | "pong"): m is Extract<ServerMessage, { type: K }> =>
    m !== "pong" && m.type === type;

let clock = hlc.start("smoke-device");
function change(overrides: Partial<Change> = {}): Change {
  clock = hlc.tick(clock, Date.now());
  return {
    id: Bun.randomUUIDv7(),
    spaceId,
    table: "item",
    rowId: Bun.randomUUIDv7(),
    field: "title",
    value: "Paint hall",
    hlc: hlc.encode(clock),
    userId: tester.userId,
    schemaVersion: SCHEMA_VERSION,
    ...overrides,
  };
}

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failures++;
}

check("refuses a connection without a session", (await Device.open("0".repeat(64))) === undefined);

const a = await Device.open(token);
const b = await Device.open(token);
check("accepts two devices with a member's session", a !== undefined && b !== undefined);
if (!a || !b) process.exit(1);

a.send({ type: "pull", after: 0 });
const start = (await a.next(is("caught_up")))?.upTo ?? -1;
check(`a pull from the start ends caught up (${start} already logged)`, start >= 0);

const edit = change();
a.send({ type: "push", changes: [edit] });
check("acknowledges a new change", (await a.next(is("ack")))?.accepted.includes(edit.id) === true);
check("passes it on to the other device", (await b.next(is("changes")))?.changes[0]?.change.id === edit.id);

a.send({ type: "push", changes: [edit] });
check("acknowledges the same change sent again", (await a.next(is("ack")))?.accepted.includes(edit.id) === true);
check("doesn't pass on a duplicate", (await b.next(is("changes"), 500)) === undefined);

const ahead = change({ hlc: hlc.encode({ wall: Date.now() + 2 * 60 * 60 * 1000, counter: 0, node: "smoke-device" }) });
a.send({ type: "push", changes: [ahead] });
check("refuses a change stamped two hours ahead", (await a.next(is("ack")))?.refused[0]?.reason === "clock_ahead");

const elsewhere = change({ spaceId: Bun.randomUUIDv7() });
b.send({ type: "push", changes: [elsewhere] });
check("refuses a change for another space", (await b.next(is("ack")))?.refused[0]?.reason === "wrong_space");

b.send({ type: "pull", after: start });
const pulled = await b.next(is("changes"));
const caughtUp = await b.next(is("caught_up"));
check("a pull returns only what was logged since", pulled?.changes.length === 1 && pulled.changes[0]?.change.id === edit.id);
check("and ends caught up on it", caughtUp?.upTo === start + 1);

a.send("not json");
check("answers a malformed message with an error", (await a.next(is("error"))) !== undefined);

a.send("ping");
check("answers a ping", (await a.next((m): m is "pong" => m === "pong")) === "pong");

a.close();
b.close();

// Accounts, over HTTP. Each run signs up new users with made-up emails.
const http = HTTP_BASE;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${http}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const session = (withToken: string) => fetch(`${http}/auth/session`, { headers: { Authorization: `Bearer ${withToken}` } });
const email = `smoke-${Bun.randomUUIDv7()}@example.com`;

// Signing up needs the sign-up key.
const signupKey = process.env.SIGNUP_KEY ?? "";
if (!signupKey) throw new Error("SIGNUP_KEY isn't set: copy .env.example to .env and fill it in");
const signUpAs = async (who: string, password: string, extra: Record<string, unknown> = {}) =>
  post("/auth/sign-up", { ...(await credentials(who, password)), signupKey, ...extra });
check("refuses to sign up without the sign-up key", (await post("/auth/sign-up", await credentials(`x${Bun.randomUUIDv7()}@example.com`, "correct horse battery"))).status === 400);
check(
  "refuses to sign up with the wrong sign-up key",
  (await post("/auth/sign-up", { ...(await credentials(`x${Bun.randomUUIDv7()}@example.com`, "correct horse battery")), signupKey: "00000-00000" })).status === 403,
);
const signUp = await signUpAs(email.toUpperCase(), "correct horse battery");
const first = SignedIn.safeParse(await signUp.json()).data;
check("signs up a new account", signUp.status === 201 && first?.user.email === email);
if (!first) process.exit(1);
check("refuses a second account for the same email", (await signUpAs(email, "another one")).status === 409);
check("refuses a password sent as it is", (await post("/auth/sign-up", { email: `x${email}`, key: "correct horse battery", signupKey })).status === 400);

const checked = await session(first.token);
check("knows whose the new session is", SessionInfo.safeParse(await checked.json()).data?.user.id === first.user.id);
check("refuses a made-up session", (await session("0".repeat(64))).status === 401);
check("refuses no session", (await fetch(`${http}/auth/session`)).status === 401);

const wrong = await post("/auth/sign-in", await credentials(email, "wrong horse"));
const unknown = await post("/auth/sign-in", await credentials(`nobody-${email}`, "correct horse battery"));
check("refuses a wrong password and an unknown email alike", wrong.status === 401 && unknown.status === 401 && (await wrong.text()) === (await unknown.text()));
const signIn = await post("/auth/sign-in", await credentials(` ${email.toUpperCase()}`, "correct horse battery"));
const second = SignedIn.safeParse(await signIn.json()).data;
check("signs in with the right password, however the email is typed", second?.user.id === first.user.id && second.token !== first.token);

const signOut = await post("/auth/sign-out", {}, { Authorization: `Bearer ${first.token}` });
check("signs out", signOut.status === 204 && (await session(first.token)).status === 401);
check("leaves the account's other sessions signed in", (await session(second?.token ?? "")).status === 200);

// Spaces and invites, as the account signed in above and a partner.
const get = (path: string, withToken: string) => fetch(`${http}${path}`, { headers: { Authorization: `Bearer ${withToken}` } });
const auth = (withToken: string) => ({ Authorization: `Bearer ${withToken}` });
const sam = second?.token ?? "";
const samSpaces = Spaces.safeParse(await (await get("/spaces", sam)).json()).data?.spaces ?? [];
check("signing up made the account's first space", samSpaces.length === 1 && samSpaces[0]?.name === "My space");
const home = samSpaces[0]?.id ?? "";

const partnerEmail = `smoke-${Bun.randomUUIDv7()}@example.com`;
const partnerUp = await signUpAs(partnerEmail, "correct horse battery", { spaceName: "Alex's" });
const alexSignedIn = SignedIn.safeParse(await partnerUp.json()).data;
const alex = alexSignedIn?.token ?? "";
const alexBefore = Spaces.safeParse(await (await get("/spaces", alex)).json()).data?.spaces ?? [];
check("names a first space at sign-up", alexBefore.length === 1 && alexBefore[0]?.name === "Alex's");

check("won't make an invite to someone else's space", (await post(`/spaces/${alexBefore[0]?.id}/invites`, {}, auth(sam))).status === 404);
check("won't make an invite without a session", (await post(`/spaces/${home}/invites`, {})).status === 401);
const invite = Invite.safeParse(await (await post(`/spaces/${home}/invites`, {}, auth(sam))).json()).data;
check("a member makes an invite code that lasts a week", invite !== undefined && Math.abs(invite.expiresAt - Date.now() - 7 * 86_400_000) < 60_000);

check("refuses a made-up invite code", (await post("/invites/redeem", { code: "00000-00000" }, auth(alex))).status === 404);
const joined = await post("/invites/redeem", { code: invite?.code.toLowerCase().replace("-", " ") ?? "" }, auth(alex));
check("joins the space with the code, however it's typed", joined.status === 200 && Space.safeParse(await joined.json()).data?.id === home);
const alexAfter = Spaces.safeParse(await (await get("/spaces", alex)).json()).data?.spaces ?? [];
check("and is then in both spaces", alexAfter.length === 2 && alexAfter.some((space) => space.id === home));
check("refuses a code that's been used", (await post("/invites/redeem", { code: invite?.code ?? "" }, auth(sam))).status === 410);
const another = Invite.safeParse(await (await post(`/spaces/${home}/invites`, {}, auth(alex))).json()).data;
check("refuses to add someone already in the space", (await post("/invites/redeem", { code: another?.code ?? "" }, auth(sam))).status === 409);
const members = Members.safeParse(await (await get(`/spaces/${home}/members`, alex)).json()).data?.members ?? [];
check("lists a space's members, by email, to its members", members.length === 2 && members.some((m) => m.email === email) && members.some((m) => m.email === partnerEmail));
check("won't list the members of someone else's space", (await get(`/spaces/${alexBefore[0]?.id}/members`, sam)).status === 404);

// Syncing: a session and membership of the space, nothing less.
const samDevice = await Device.open(sam, home);
const alexDevice = await Device.open(alex, home);
check("a member's session connects to the space", samDevice !== undefined && alexDevice !== undefined);
check("a session can't connect to a space its user isn't in", (await Device.open(sam, alexBefore[0]?.id)) === undefined);
const signedOut = await post("/auth/sign-in", await credentials(email, "correct horse battery"));
const gone = SignedIn.safeParse(await signedOut.json()).data?.token ?? "";
await post("/auth/sign-out", {}, auth(gone));
check("a signed-out session can't connect", (await Device.open(gone, home)) === undefined);
const samId = second?.user.id ?? "";
const inHome = change({ spaceId: home, userId: samId });
samDevice?.send({ type: "push", changes: [inHome, change({ userId: samId })] });
const homeAck = await samDevice?.next(is("ack"));
check("the space's object knows which space it is", homeAck?.accepted[0] === inHome.id && homeAck.refused[0]?.reason === "wrong_space");
check("and passes changes to the space's other members", (await alexDevice?.next(is("changes")))?.changes[0]?.change.id === inHome.id);
samDevice?.send({ type: "push", changes: [change({ spaceId: home, userId: tester.userId })] });
check("refuses a change claiming another user", (await samDevice?.next(is("ack")))?.refused[0]?.reason === "wrong_user");
// A comment is only its writer's to change.
const commentId = Bun.randomUUIDv7();
const onComment = (userId: string, value: string) => change({ spaceId: home, userId, table: "comment", rowId: commentId, field: "body", value });
samDevice?.send({ type: "push", changes: [onComment(samId, "Shall we book the barn?")] });
check("takes a new comment", (await samDevice?.next(is("ack")))?.accepted.length === 1);
alexDevice?.send({ type: "push", changes: [onComment(alexSignedIn?.user.id ?? "", "Edited by someone else")] });
check("refuses a change to someone else's comment", (await alexDevice?.next(is("ack")))?.refused[0]?.reason === "not_yours");
samDevice?.send({ type: "push", changes: [onComment(samId, "Shall we book the barn, or the lake?")] });
check("takes its writer's own edit", (await samDevice?.next(is("ack")))?.accepted.length === 1);
// A document edit that would make the document too big to keep is refused.
const big = new Y.Doc();
big.getText("body").insert(0, "x".repeat(MAX_DOC_BYTES + 1000));
samDevice?.send({ type: "doc_update", docId: "smoke-big", update: toBase64(Y.encodeStateAsUpdate(big)) });
check("refuses a document too big to keep", (await samDevice?.next(is("error")))?.message === "the document is too large");
samDevice?.close();
alexDevice?.close();

// Reading links for notes: members only, public pages only.
const preview = (spaceId_: string, url: string, withToken?: string) => post(`/spaces/${spaceId_}/link-preview`, { url }, withToken ? auth(withToken) : {});
check("won't read a link without a session", (await preview(home, "https://example.com/")).status === 401);
check("won't read a link in someone else's space", (await preview(alexBefore[0]?.id ?? "", "https://example.com/", sam)).status === 404);
check("won't read this machine or a private network", (await preview(home, "http://127.0.0.1:8787/", sam)).status === 400 && (await preview(home, "http://192.168.1.1/", sam)).status === 400);
const read = LinkPreview.safeParse(await (await preview(home, "https://example.com/", sam)).json()).data;
check(`reads a page's title ("${read?.title}")`, read?.title === "Example Domain");
const unreadable = LinkPreview.safeParse(await (await preview(home, "https://example.invalid/", sam)).json()).data;
check("answers with nothing for a page that can't be reached", unreadable?.title === null && unreadable.image === null);

// Files: members only, stored by the SHA-256 of their content, up to 25 MB each and 2 GB a space.
const sha256 = async (bytes: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const putFile = (spaceId_: string, hash: string, body: Uint8Array<ArrayBuffer>, withToken?: string) =>
  fetch(`${http}/spaces/${spaceId_}/files/${hash}`, { method: "PUT", body, headers: withToken ? auth(withToken) : {} });
const getFile = (spaceId_: string, hash: string, withToken: string) => fetch(`${http}/spaces/${spaceId_}/files/${hash}`, { headers: auth(withToken) });
const scan = new TextEncoder().encode(`A scan of a contract, ${Bun.randomUUIDv7()}`);
const scanHash = await sha256(scan);
check("won't store a file without a session", (await putFile(home, scanHash, scan)).status === 401);
check("won't store a file in someone else's space", (await putFile(alexBefore[0]?.id ?? "", scanHash, scan, sam)).status === 404);
check("won't store a file under a name that isn't a hash", (await putFile(home, "not-a-hash", scan, sam)).status === 404);
check("won't store a file whose content doesn't match its hash", (await putFile(home, scanHash, new TextEncoder().encode("something else"), sam)).status === 400);
check("stores a member's file", (await putFile(home, scanHash, scan, sam)).status === 201);
check("keeps the same file once", (await putFile(home, scanHash, scan, alex)).status === 200);
const fetched = await getFile(home, scanHash, alex);
check("gives the file back to another member, exactly", fetched.status === 200 && (await sha256(new Uint8Array(await fetched.arrayBuffer()))) === scanHash);
const outsider = SignedIn.safeParse(await (await signUpAs(`smoke-${Bun.randomUUIDv7()}@example.com`, "correct horse battery")).json()).data?.token ?? "";
check("won't give a file to someone outside the space", (await getFile(home, scanHash, outsider)).status === 404);
check("says there's no such file for one never stored", (await getFile(home, "f".repeat(64), sam)).status === 404);
const tooBig = new Uint8Array(25 * 1024 * 1024 + 1);
check("refuses a file over 25 MB", (await putFile(home, await sha256(tooBig), tooBig, sam)).status === 413);
// The cap is checked against what D1 says the space holds, so on wrangler
// dev the space is made to look full rather than filled.
if (new URL(http).hostname === "127.0.0.1" || new URL(http).hostname === "localhost") {
  // A file on a note, for the tidy-up to keep.
  const keptBytes = new TextEncoder().encode(`A photo on a note, ${Bun.randomUUIDv7()}`);
  const keptHash = await sha256(keptBytes);
  check("stores a file for a note", (await putFile(home, keptHash, keptBytes, sam)).status === 201);
  const keeper = await Device.open(sam, home);
  const projectPhotoBytes = new TextEncoder().encode(`A project's photo, ${Bun.randomUUIDv7()}`);
  const projectPhotoHash = await sha256(projectPhotoBytes);
  check("stores a project's photo", (await putFile(home, projectPhotoHash, projectPhotoBytes, sam)).status === 201);
  keeper?.send({
    type: "push",
    changes: [
      change({ spaceId: home, userId: samId, table: "attachment", rowId: Bun.randomUUIDv7(), field: "file_hash", value: keptHash }),
      change({ spaceId: home, userId: samId, table: "project", rowId: Bun.randomUUIDv7(), field: "image_hash", value: projectPhotoHash }),
    ],
  });
  await keeper?.next(is("ack"));
  keeper?.close();
  const seeded = Bun.spawnSync(["bunx", "wrangler", "d1", "execute", "DB", "--local", "--command", `INSERT INTO file (space_id, hash, size, stored_at) VALUES ('${home.replace(/'/g, "")}', '${"0".repeat(64)}', ${2 * 1024 * 1024 * 1024}, 0)`]);
  const photo = new TextEncoder().encode(`A photo, ${Bun.randomUUIDv7()}`);
  check("refuses a file once the space holds 2 GB", seeded.exitCode === 0 && (await putFile(home, await sha256(photo), photo, sam)).status === 507);

  // The daily tidy-up: a file on a note stays; one nothing wants, stored
  // over 30 days ago, goes, and frees its space. The files are made to
  // look old rather than waited for.
  const aged = Bun.spawnSync(["bunx", "wrangler", "d1", "execute", "DB", "--local", "--command", `UPDATE file SET stored_at = 0 WHERE space_id = '${home.replace(/'/g, "")}'`]);
  await fetch(`${http}/__scheduled`);
  check("the tidy-up clears a file nothing wants", aged.exitCode === 0 && (await getFile(home, scanHash, sam)).status === 404);
  check("and keeps one on a note", (await getFile(home, keptHash, sam)).status === 200);
  check("and a project's photo", (await getFile(home, projectPhotoHash, sam)).status === 200);
  check("and the space has room again", (await putFile(home, await sha256(photo), photo, sam)).status === 201);
}

const locked = `smoke-${Bun.randomUUIDv7()}@example.com`;
await signUpAs(locked, "correct horse battery");
for (let i = 0; i < 10; i++) await post("/auth/sign-in", { email: locked, key: toBase64(crypto.getRandomValues(new Uint8Array(32))) });
check("stops signing in after 10 wrong passwords", (await post("/auth/sign-in", await credentials(locked, "correct horse battery"))).status === 429);

// Names and photos belong to the account, and show to whoever shares a space with it.
const alexId = alexSignedIn?.user.id ?? "";
const putJson = (path: string, body: unknown, withToken: string) =>
  fetch(`${http}${path}`, { method: "PUT", headers: { "Content-Type": "application/json", ...auth(withToken) }, body: JSON.stringify(body) });
check("won't set a name without a session", (await fetch(`${http}/me/profile`, { method: "PUT", body: JSON.stringify({ name: "Sam" }) })).status === 401);
check("refuses a name that's too long", (await putJson("/me/profile", { name: "x".repeat(61) }, sam)).status === 400);
check("sets a name", (await putJson("/me/profile", { name: "  Sam " }, sam)).status === 200);
const portrait = new TextEncoder().encode(`A small square photo, ${Bun.randomUUIDv7()}`);
const portraitHash = await sha256(portrait);
const putPhoto = (hash: string, body: Uint8Array<ArrayBuffer>, withToken: string) => fetch(`${http}/me/photo/${hash}`, { method: "PUT", body, headers: auth(withToken) });
check("refuses a photo that isn't what its hash says", (await putPhoto("0".repeat(64), portrait, sam)).status === 400);
check("refuses a photo over 200 KB", (await putPhoto(portraitHash, new Uint8Array(200_001), sam)).status === 413);
check("sets a photo", (await putPhoto(portraitHash, portrait, sam)).status === 201);
const seen = Members.safeParse(await (await get(`/spaces/${home}/members`, alex)).json()).data?.members.find((m) => m.id === samId);
check("lists a member's name and photo to the others in the space", seen?.name === "Sam" && seen.photoHash === portraitHash);
const photoOf = (owner: string, hash: string, withToken: string) => fetch(`${http}/people/${owner}/photo/${hash}`, { headers: auth(withToken) });
const photo = await photoOf(samId, portraitHash, alex);
check("returns the photo to someone in a space with them", photo.status === 200 && (await sha256(new Uint8Array(await photo.arrayBuffer()))) === portraitHash);
const outsiderUp = SignedIn.safeParse(await (await signUpAs(`smoke-${Bun.randomUUIDv7()}@example.com`, "correct horse battery")).json()).data;
check("won't return a photo to someone who shares no space with them", (await photoOf(samId, portraitHash, outsiderUp?.token ?? "")).status === 404);
check("won't return a photo that isn't theirs", (await photoOf(alexId, portraitHash, sam)).status === 404);
check("takes a photo away", (await fetch(`${http}/me/photo`, { method: "DELETE", headers: auth(sam) })).status === 200);
check("and no longer returns it", (await photoOf(samId, portraitHash, alex)).status === 404);
await putJson("/me/profile", { name: "" }, sam);
const unnamed = Members.safeParse(await (await get(`/spaces/${home}/members`, alex)).json()).data?.members.find((m) => m.id === samId);
check("clears a name set to nothing", unnamed?.name === null && unnamed.photoHash === null);

// An open connection ends with its session: once the last check is old
// enough, its next edit finds the session gone and the server closes it.
const later = SignedIn.safeParse(await (await post("/auth/sign-in", await credentials(email, "correct horse battery"))).json()).data;
const stale = await Device.open(later?.token ?? "", home);
await post("/auth/sign-out", {}, auth(later?.token ?? ""));
await Bun.sleep(RECHECK_EDITS_MS + 1000);
stale?.send({ type: "push", changes: [change({ spaceId: home, userId: samId })] });
await stale?.next(is("ack"), 2000);
check("closes an open connection whose session has ended", stale?.closedWith === 4001);

const answer = await fetch(`${http}/auth/session`);
check(
  "sends security headers",
  answer.headers.get("X-Content-Type-Options") === "nosniff" && answer.headers.get("Cache-Control") === "no-store" && answer.headers.get("Strict-Transport-Security") !== null,
);

const preflight = (origin: string) => fetch(`${http}/auth/sign-in`, { method: "OPTIONS", headers: { Origin: origin } });
check("lets the app's pages call it", (await preflight("tauri://localhost")).headers.get("Access-Control-Allow-Origin") === "tauri://localhost");
check("doesn't let other sites call it", (await preflight("https://example.com")).headers.get("Access-Control-Allow-Origin") === null);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
