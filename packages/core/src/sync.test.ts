import { describe, expect, test } from "bun:test";
import * as Y from "yjs";
import { fromBase64, toBase64 } from "./bytes";
import { SUBPROTOCOL, type ClientMessage, type ServerMessage } from "./protocol";
import { LocalStore } from "./store";
import { MAX_RETRY_MS, PING_EVERY_MS, SILENT_LIMIT_MS, SyncClient, type Connect, type Schedule, type SyncStatus } from "./sync";
import { bunSql } from "./test-sql";

const spaceId = "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f";

// A server the test plays by hand: it sees what the client sends and says what it's told to.
class FakeSocket {
  readonly sent: (ClientMessage | "ping")[] = [];
  closed = false;
  constructor(
    readonly protocols: string[],
    private readonly on: Parameters<Connect>[2],
  ) {}
  send(data: string) {
    this.sent.push(data === "ping" ? "ping" : (JSON.parse(data) as ClientMessage));
  }
  close() {
    this.closed = true;
  }
  open() {
    this.on.open();
  }
  reply(message: ServerMessage | "pong") {
    this.on.message(message === "pong" ? "pong" : JSON.stringify(message));
  }
  hangUp() {
    this.on.close();
  }
  pushes() {
    return this.sent.flatMap((m) => (m !== "ping" && m.type === "push" ? [m.changes.map((c) => c.id)] : []));
  }
}

// Time that only moves when the test moves it.
class FakeTime {
  t = 0;
  private tasks: { at: number; run: () => void; cancelled: boolean }[] = [];
  readonly delays: number[] = [];
  now = () => this.t;
  schedule: Schedule = (ms, run) => {
    const task = { at: this.t + ms, run, cancelled: false };
    this.tasks.push(task);
    this.delays.push(ms);
    return () => {
      task.cancelled = true;
    };
  };
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      const next = this.tasks.filter((t) => !t.cancelled && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.t = next.at;
      next.cancelled = true;
      next.run();
    }
    this.t = end;
  }
}

async function setup() {
  const time = new FakeTime();
  const store = await LocalStore.open(bunSql(), { spaceId, userId: "user_a", now: () => 1_764_460_800_000 + time.t });
  const sockets: FakeSocket[] = [];
  const statuses: SyncStatus[] = [];
  let remoteChanges = 0;
  const client = new SyncClient(store, {
    url: "ws://test/spaces/x/sync",
    token: "secret",
    connect: (_url, protocols, on) => {
      const socket = new FakeSocket(protocols, on);
      sockets.push(socket);
      return socket;
    },
    schedule: time.schedule,
    now: time.now,
    random: () => 1,
    onStatus: (s) => statuses.push(s),
    onRemoteChanges: () => remoteChanges++,
  });
  const socket = (i = sockets.length - 1) => {
    const s = sockets[i];
    if (!s) throw new Error(`no socket ${i}`);
    return s;
  };
  return { time, store, client, sockets, socket, statuses, remoteChanges: () => remoteChanges };
}

// A change made on another device, as the server would send it.
async function fromAnotherDevice(title: string) {
  const other = await LocalStore.open(bunSql(), { spaceId, userId: "user_b" });
  const [change] = await other.edit("item", "0193f6c2-7a1e-7c3d-9f00-000000000001", { title });
  if (!change) throw new Error("no change");
  return change;
}

describe("connecting", () => {
  test("sends the token as the second subprotocol", async () => {
    const { client, socket } = await setup();
    client.start();
    expect(socket().protocols).toEqual([SUBPROTOCOL, "secret"]);
  });

  test("asks for what it missed, then sends the outbox", async () => {
    const { client, store, socket, statuses } = await setup();
    const id = await store.create("item", { title: "Get quotes", status: "todo" });
    client.start();
    socket().open();
    await client.settled();
    const [pull, push] = socket().sent;
    expect(pull).toEqual({ type: "pull", after: 0 });
    expect(push !== "ping" && push?.type === "push" && push.changes.map((c) => [c.rowId, c.field])).toEqual([
      [id, "title"],
      [id, "status"],
    ]);
    expect(statuses).toEqual(["connecting", "syncing"]);
  });

  test("is synced once caught up and everything sent is acknowledged", async () => {
    const { client, store, socket } = await setup();
    await store.create("item", { title: "Get quotes" });
    client.start();
    socket().open();
    await client.settled();
    socket().reply({ type: "caught_up", upTo: 0 });
    await client.settled();
    expect(client.status).toBe("syncing");
    socket().reply({ type: "ack", accepted: socket().pushes()[0] ?? [], refused: [] });
    await client.settled();
    expect(client.status).toBe("synced");
    expect(await store.outbox()).toEqual([]);
  });
});

describe("before the connection opens", () => {
  test("a local edit waits instead of being sent", async () => {
    const errors: unknown[] = [];
    const store = await LocalStore.open(bunSql(), { spaceId, userId: "user_a" });
    const sockets: FakeSocket[] = [];
    const client = new SyncClient(store, {
      url: "ws://test",
      token: "secret",
      connect: (_url, protocols, on) => {
        const socket = new FakeSocket(protocols, on);
        // A real WebSocket throws if sent to before it opens.
        socket.send = () => {
          throw new Error("InvalidStateError");
        };
        sockets.push(socket);
        return socket;
      },
      onError: (e) => errors.push(e),
    });
    client.start();
    await store.create("item", { title: "Get quotes" });
    client.changed();
    await client.settled();
    expect(errors).toEqual([]);
    expect(await store.outbox()).toHaveLength(1);
  });
});

describe("while connected", () => {
  test("applies changes from the server and tells the UI", async () => {
    const { client, store, socket, remoteChanges } = await setup();
    client.start();
    socket().open();
    socket().reply({ type: "changes", changes: [{ seq: 1, change: await fromAnotherDevice("Paint hall") }] });
    await client.settled();
    expect((await store.items()).map((i) => i.title)).toEqual(["Paint hall"]);
    expect(await store.lastSeq()).toBe(1);
    expect(remoteChanges()).toBe(1);
  });

  test("sends a local edit straight away, and only once while it waits for the ack", async () => {
    const { client, store, socket } = await setup();
    client.start();
    socket().open();
    socket().reply({ type: "caught_up", upTo: 0 });
    await client.settled();
    expect(client.status).toBe("synced");
    await store.create("item", { title: "Get quotes" });
    client.changed();
    client.changed();
    await client.settled();
    expect(socket().pushes()).toHaveLength(1);
    expect(client.status).toBe("syncing");
  });

  test("doesn't send a refused change again", async () => {
    const { client, store, socket } = await setup();
    await store.create("item", { title: "Get quotes" });
    client.start();
    socket().open();
    await client.settled();
    socket().reply({ type: "ack", accepted: [], refused: (socket().pushes()[0] ?? []).map((id) => ({ id, reason: "clock_ahead" as const })) });
    await client.settled();
    client.changed();
    await client.settled();
    expect(socket().pushes()).toHaveLength(1);
  });
});

describe("losing the connection", () => {
  test("retries with doubling delays up to the limit", async () => {
    const { client, time, socket, sockets } = await setup();
    client.start();
    for (let i = 0; i < 7; i++) {
      socket().hangUp();
      time.advance(MAX_RETRY_MS);
    }
    expect(time.delays).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
    expect(sockets).toHaveLength(8);
    expect(client.status).toBe("connecting");
  });

  test("sends unacknowledged changes again on the next connection", async () => {
    const { client, store, time, socket } = await setup();
    await store.create("item", { title: "Get quotes" });
    client.start();
    socket().open();
    await client.settled();
    const first = socket().pushes();
    socket().hangUp();
    time.advance(1000);
    socket().open();
    await client.settled();
    expect(socket().pushes()).toEqual(first);
  });

  test("starts the backoff again after a connection opens", async () => {
    const { client, time, socket } = await setup();
    client.start();
    socket().hangUp();
    time.advance(1000);
    socket().hangUp();
    time.advance(2000);
    socket().open();
    socket().hangUp();
    expect(time.delays).toEqual([1000, 2000, PING_EVERY_MS, 1000]);
  });

  test("waking reconnects at once instead of waiting", async () => {
    const { client, time, socket, sockets } = await setup();
    client.start();
    socket().hangUp();
    client.wake();
    expect(sockets).toHaveLength(2);
    time.advance(MAX_RETRY_MS);
    expect(sockets).toHaveLength(2);
  });

  test("after waking, the next failure retries after the shortest delay again", async () => {
    const { client, time, socket } = await setup();
    client.start();
    socket().hangUp();
    time.advance(1000);
    socket().hangUp();
    client.wake();
    socket().hangUp();
    expect(time.delays).toEqual([1000, 2000, 1000]);
  });

  test("a connection that goes silent is dropped and replaced", async () => {
    const { client, time, socket, sockets } = await setup();
    client.start();
    socket().open();
    time.advance(PING_EVERY_MS);
    expect(socket().sent).toContain("ping");
    socket().reply("pong");
    time.advance(PING_EVERY_MS);
    expect(socket(0).closed).toBe(false);
    time.advance(SILENT_LIMIT_MS);
    expect(socket(0).closed).toBe(true);
    expect(client.status).toBe("connecting");
    time.advance(MAX_RETRY_MS);
    expect(sockets).toHaveLength(2);
  });

  test("ignores anything a dropped connection says afterwards", async () => {
    const { client, store, time, socket } = await setup();
    client.start();
    socket().open();
    time.advance(PING_EVERY_MS * 3);
    socket(0).reply({ type: "changes", changes: [{ seq: 1, change: await fromAnotherDevice("Too late") }] });
    await client.settled();
    expect(await store.items()).toEqual([]);
  });
});

describe("stopping", () => {
  test("goes offline and stays offline, with edits still saved locally", async () => {
    const { client, store, time, socket, sockets } = await setup();
    client.start();
    socket().open();
    client.stop();
    expect(socket().closed).toBe(true);
    expect(client.status).toBe("offline");
    await store.create("item", { title: "Get quotes" });
    client.changed();
    client.wake();
    time.advance(MAX_RETRY_MS * 2);
    await client.settled();
    expect(sockets).toHaveLength(1);
    expect(await store.outbox()).toHaveLength(1);
  });
});

describe("documents", () => {
  const textOf = (doc: Y.Doc) => doc.getText("body").toString();
  const docWith = (text: string) => {
    const doc = new Y.Doc();
    doc.getText("body").insert(0, text);
    return doc;
  };
  const docMessages = (socket: FakeSocket) =>
    socket.sent.flatMap((m) => (m !== "ping" && (m.type === "doc_sync" || m.type === "doc_update") ? [m] : []));

  test("on connecting, says what it has of each attached document", async () => {
    const { client, socket } = await setup();
    const doc = docWith("Kitchen plan");
    client.attachDoc("notes", doc);
    client.start();
    socket().open();
    expect(docMessages(socket())).toEqual([{ type: "doc_sync", docId: "notes", stateVector: toBase64(Y.encodeStateVector(doc)) }]);
  });

  test("applies what the server sends, and sends back what the server is missing", async () => {
    const { client, socket } = await setup();
    const mine = docWith("Mine. ");
    const servers = docWith("Theirs.");
    client.attachDoc("notes", mine);
    client.start();
    socket().open();
    socket().reply({
      type: "doc_sync",
      docId: "notes",
      update: toBase64(Y.encodeStateAsUpdate(servers, Y.encodeStateVector(mine))),
      stateVector: toBase64(Y.encodeStateVector(servers)),
    });
    await client.settled();
    const sent = docMessages(socket()).find((m) => m.type === "doc_update");
    if (sent?.type !== "doc_update") throw new Error("nothing sent back");
    Y.applyUpdate(servers, fromBase64(sent.update));
    expect(textOf(mine)).toBe(textOf(servers));
    expect(textOf(mine)).toContain("Mine. ");
    expect(textOf(mine)).toContain("Theirs.");
  });

  test("sends nothing back when the server already has everything", async () => {
    const { client, socket } = await setup();
    const doc = docWith("Same");
    client.attachDoc("notes", doc);
    client.start();
    socket().open();
    socket().reply({ type: "doc_sync", docId: "notes", update: toBase64(new Uint8Array([0, 0])), stateVector: toBase64(Y.encodeStateVector(doc)) });
    await client.settled();
    expect(docMessages(socket()).filter((m) => m.type === "doc_update")).toEqual([]);
  });

  test("sends local edits as they're made, but not edits it received", async () => {
    const { client, socket } = await setup();
    const doc = new Y.Doc();
    client.attachDoc("notes", doc);
    client.start();
    socket().open();
    doc.getText("body").insert(0, "Typed here");
    socket().reply({ type: "doc_update", docId: "notes", update: toBase64(Y.encodeStateAsUpdate(docWith("Typed there"))) });
    await client.settled();
    const updates = docMessages(socket()).filter((m) => m.type === "doc_update");
    expect(updates).toHaveLength(1);
    expect(textOf(doc)).toContain("Typed there");
  });

  test("edits made offline go on the next connection", async () => {
    const { client, socket } = await setup();
    const doc = new Y.Doc();
    client.attachDoc("notes", doc);
    client.start();
    doc.getText("body").insert(0, "Written offline");
    expect(docMessages(socket())).toEqual([]);
    socket().open();
    socket().reply({ type: "doc_sync", docId: "notes", update: toBase64(new Uint8Array([0, 0])), stateVector: toBase64(new Uint8Array([0])) });
    await client.settled();
    const sent = docMessages(socket()).find((m) => m.type === "doc_update");
    if (sent?.type !== "doc_update") throw new Error("nothing sent");
    const server = new Y.Doc();
    Y.applyUpdate(server, fromBase64(sent.update));
    expect(textOf(server)).toBe("Written offline");
  });

  test("a detached document is left alone", async () => {
    const { client, socket } = await setup();
    const doc = new Y.Doc();
    const detach = client.attachDoc("notes", doc);
    detach();
    client.start();
    socket().open();
    doc.getText("body").insert(0, "Not synced");
    expect(docMessages(socket())).toEqual([]);
  });
});

describe("documents that aren't open", () => {
  const textOf = (state: Uint8Array | undefined) => {
    const doc = new Y.Doc();
    if (state) Y.applyUpdate(doc, state);
    return doc.getText("body").toString();
  };
  const stateWith = (text: string) => {
    const doc = new Y.Doc();
    doc.getText("body").insert(0, text);
    return Y.encodeStateAsUpdate(doc);
  };
  const docSyncs = (socket: FakeSocket) => socket.sent.flatMap((m) => (m !== "ping" && m.type === "doc_sync" ? [m] : []));
  const docUpdates = (socket: FakeSocket) => socket.sent.flatMap((m) => (m !== "ping" && m.type === "doc_update" ? [m] : []));

  test("on connecting, says what it has saved of every note and task, once each", async () => {
    const { client, store, socket } = await setup();
    const note = await store.create("note", { title: "Cake ideas" });
    const task = await store.create("item", { title: "Book the venue", status: "todo" });
    const lemon = stateWith("Lemon");
    await store.mergeDoc(note, lemon);
    client.attachDoc(task, new Y.Doc());
    client.start();
    socket().open();
    socket().reply({ type: "caught_up", upTo: 0 });
    await client.settled();
    expect(docSyncs(socket()).map((m) => m.docId).sort()).toEqual([note, task].sort());
    expect(docSyncs(socket()).find((m) => m.docId === note)?.stateVector).toBe(toBase64(Y.encodeStateVectorFromUpdate(lemon)));
  });

  test("saves what the server sends, and sends back words written offline", async () => {
    const { client, store, socket } = await setup();
    const note = await store.create("note", { title: "Cake ideas" });
    await store.mergeDoc(note, stateWith("Mine. "));
    const theirs = stateWith("Theirs.");
    client.start();
    socket().open();
    await client.settled();
    socket().reply({ type: "doc_sync", docId: note, update: toBase64(theirs), stateVector: toBase64(Y.encodeStateVectorFromUpdate(theirs)) });
    await client.settled();
    const saved = textOf(await store.loadDoc(note));
    expect(saved).toContain("Mine. ");
    expect(saved).toContain("Theirs.");
    const [sent] = docUpdates(socket());
    expect(textOf(sent && fromBase64(sent.update))).toBe("Mine. ");
  });

  test("sends nothing back when the server has everything, and saves nothing new", async () => {
    const { client, store, socket } = await setup();
    const note = await store.create("note", { title: "Cake ideas" });
    client.start();
    socket().open();
    await client.settled();
    socket().reply({ type: "doc_sync", docId: note, update: toBase64(new Uint8Array([0, 0])), stateVector: toBase64(new Uint8Array([0])) });
    await client.settled();
    expect(docUpdates(socket())).toEqual([]);
    expect(await store.loadDoc(note)).toBeUndefined();
  });

  test("saves edits other devices make while connected, and says so", async () => {
    const { client, store, socket, remoteChanges } = await setup();
    const note = await store.create("note", { title: "Cake ideas" });
    client.start();
    socket().open();
    socket().reply({ type: "doc_update", docId: note, update: toBase64(stateWith("Typed there")) });
    await client.settled();
    expect(textOf(await store.loadDoc(note))).toBe("Typed there");
    expect(remoteChanges()).toBe(1);
  });

  test("says when the server's words for a document arrive, but not when there were none", async () => {
    const { client, store, socket, remoteChanges } = await setup();
    const note = await store.create("note", { title: "Cake ideas" });
    client.start();
    socket().open();
    await client.settled();
    socket().reply({ type: "doc_sync", docId: note, update: toBase64(new Uint8Array([0, 0])), stateVector: toBase64(new Uint8Array([0])) });
    await client.settled();
    expect(remoteChanges()).toBe(0);
    const theirs = stateWith("Theirs.");
    socket().reply({ type: "doc_sync", docId: note, update: toBase64(theirs), stateVector: toBase64(Y.encodeStateVectorFromUpdate(theirs)) });
    await client.settled();
    expect(remoteChanges()).toBe(1);
  });
});
