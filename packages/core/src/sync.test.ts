import { describe, expect, test } from "bun:test";
import { SUBPROTOCOL, type ClientMessage, type ServerMessage } from "./protocol";
import { LocalStore } from "./store";
import { SyncClient, type Connect, type SyncStatus } from "./sync";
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

async function setup() {
  const store = await LocalStore.open(bunSql(), { spaceId, userId: "user_a" });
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
    onStatus: (s) => statuses.push(s),
    onRemoteChanges: () => remoteChanges++,
  });
  const socket = (i = sockets.length - 1) => {
    const s = sockets[i];
    if (!s) throw new Error(`no socket ${i}`);
    return s;
  };
  return { store, client, sockets, socket, statuses, remoteChanges: () => remoteChanges };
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

describe("stopping", () => {
  test("goes offline, with edits still saved locally and not sent", async () => {
    const { client, store, socket } = await setup();
    client.start();
    socket().open();
    client.stop();
    expect(socket().closed).toBe(true);
    expect(client.status).toBe("offline");
    await store.create("item", { title: "Get quotes" });
    client.changed();
    await client.settled();
    expect(socket().pushes()).toEqual([]);
    expect(await store.outbox()).toHaveLength(1);
  });

  test("goes offline when the server hangs up", async () => {
    const { client, socket } = await setup();
    client.start();
    socket().open();
    socket().hangUp();
    expect(client.status).toBe("offline");
  });
});
