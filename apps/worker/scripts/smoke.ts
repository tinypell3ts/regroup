// Checks the running Worker end to end: start `bun run dev` first, then
// `bun run smoke`. Talks to it as two devices would, over real
// WebSockets, and exits non-zero if any check fails. It writes a few
// test changes into the local development space.
import {
  SCHEMA_VERSION,
  SUBPROTOCOL,
  hlc,
  parseServerMessage,
  type Change,
  type ClientMessage,
  type ServerMessage,
} from "@tiny-planner/core";

const base = process.env.SYNC_URL ?? "ws://127.0.0.1:8787";
const token = process.env.DEV_TOKEN ?? "";
const spaceId = /"DEV_SPACE_ID":\s*"([^"]+)"/.exec(await Bun.file(`${import.meta.dir}/../wrangler.jsonc`).text())?.[1] ?? "";
if (!token) throw new Error("DEV_TOKEN isn't set: copy .env.example to .env and fill it in");

class Device {
  private readonly inbox: (ServerMessage | "pong")[] = [];
  private wake: (() => void) | undefined;

  private constructor(private readonly ws: WebSocket) {
    ws.addEventListener("message", (event) => {
      const text = String(event.data);
      const message = text === "pong" ? "pong" : parseServerMessage(text);
      if (message) this.inbox.push(message);
      this.wake?.();
    });
  }

  /** A connected device, or undefined if the server refused the connection. */
  static open(withToken: string): Promise<Device | undefined> {
    const ws = new WebSocket(`${base}/spaces/${spaceId}/sync`, [SUBPROTOCOL, withToken]);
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
    userId: "smoke",
    schemaVersion: SCHEMA_VERSION,
    ...overrides,
  };
}

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failures++;
}

check("refuses a connection with the wrong token", (await Device.open("wrong-token")) === undefined);

const a = await Device.open(token);
const b = await Device.open(token);
check("accepts two devices with the right token", a !== undefined && b !== undefined);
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
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
