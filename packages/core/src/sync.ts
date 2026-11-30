import * as Y from "yjs";
import { fromBase64, toBase64 } from "./bytes";
import { BATCH_SIZE, SUBPROTOCOL, parseServerMessage, type ClientMessage, type ServerMessage } from "./protocol";
import type { LocalStore } from "./store";

// Keeps a device's local store in step with its space's Durable Object
// over one WebSocket: sends the outbox, applies what comes back, keeps
// every note's and task's Yjs document in step, and reconnects by itself. The UI never
// waits on it.

export type SyncStatus =
  // Stopped on purpose: nothing is sent until it's started again.
  | "offline"
  // Not connected, and trying (or waiting to try again).
  | "connecting"
  // Connected, with changes still going one way or the other.
  | "syncing"
  // Connected, caught up, and nothing waiting to send.
  | "synced";

export type SocketEvents = Readonly<{ open(): void; message(data: string): void; close(): void }>;
export type Socket = Readonly<{ send(data: string): void; close(): void }>;
export type Connect = (url: string, protocols: string[], on: SocketEvents) => Socket;

/** Runs `run` after `ms`, and returns a function that cancels it. */
export type Schedule = (ms: number, run: () => void) => () => void;

export const webSocketConnect: Connect = (url, protocols, on) => {
  const ws = new WebSocket(url, protocols);
  ws.addEventListener("open", () => on.open());
  ws.addEventListener("message", (event) => on.message(String(event.data)));
  // A failed connection also fires close, which is what reconnects.
  ws.addEventListener("close", () => on.close());
  return { send: (data) => ws.send(data), close: () => ws.close() };
};

// The origin given to updates applied from the server, so they aren't sent back.
const FROM_SERVER = Symbol("from the server");

const realSchedule: Schedule = (ms, run) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

// Pings keep the connection open through proxies and show when it has
// died without closing, which phones do after sleeping.
export const PING_EVERY_MS = 20_000;
export const SILENT_LIMIT_MS = 45_000;
export const MAX_RETRY_MS = 30_000;

export type SyncOptions = Readonly<{
  /** The space's sync address, such as `ws://127.0.0.1:8787/spaces/<id>/sync`. */
  url: string;
  token: string;
  connect?: Connect;
  schedule?: Schedule;
  now?: () => number;
  random?: () => number;
  onStatus?: (status: SyncStatus) => void;
  /** Changes from another device were applied, or words saved for a document not open: the UI should read the store again. */
  onRemoteChanges?: () => void;
  onError?: (error: unknown) => void;
}>;

export class SyncClient {
  private socket: Socket | undefined;
  // Bumped whenever a connection is dropped, so a dead socket's late
  // events are ignored.
  private generation = 0;
  private stopped = true;
  // A WebSocket throws if sent to before it opens.
  private opened = false;
  private caughtUp = false;
  private readonly inFlight = new Set<string>();
  private retries = 0;
  private cancelRetry: (() => void) | undefined;
  private cancelPing: (() => void) | undefined;
  private lastHeard = 0;
  // Every message and push runs in order, one at a time.
  private work: Promise<void> = Promise.resolve();
  private current: SyncStatus = "offline";
  private readonly docs = new Map<string, Y.Doc>();

  private readonly connectTo: Connect;
  private readonly schedule: Schedule;
  private readonly now: () => number;
  private readonly random: () => number;

  constructor(
    private readonly store: LocalStore,
    private readonly options: SyncOptions,
  ) {
    this.connectTo = options.connect ?? webSocketConnect;
    this.schedule = options.schedule ?? realSchedule;
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
  }

  get status(): SyncStatus {
    return this.current;
  }

  /** Connects, and keeps reconnecting until stopped. */
  start(): void {
    this.stopped = false;
    this.connect();
  }

  /** Disconnects and stays offline. Edits keep queueing in the outbox. */
  stop(): void {
    this.stopped = true;
    this.cancelRetry?.();
    this.cancelRetry = undefined;
    this.drop();
    this.setStatus("offline");
  }

  /** The app came back to the foreground or the network returned: reconnect now rather than after the backoff. */
  wake(): void {
    if (this.stopped) return;
    if (this.socket) {
      this.changed();
      return;
    }
    this.cancelRetry?.();
    this.cancelRetry = undefined;
    this.retries = 0;
    this.connect();
  }

  /** Something was edited locally: send it if connected. */
  changed(): void {
    this.enqueue(() => this.push());
  }

  /**
   * Keeps a Yjs document in step with the server's copy: edits are sent
   * as they're made while connected, and on every connection the device
   * and the server swap whatever the other is missing, which covers edits
   * made offline. Returns a function that detaches it.
   */
  attachDoc(docId: string, doc: Y.Doc): () => void {
    const onUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin !== FROM_SERVER && this.opened) this.send({ type: "doc_update", docId, update: toBase64(update) });
    };
    doc.on("update", onUpdate);
    this.docs.set(docId, doc);
    if (this.opened) this.syncDoc(docId, doc);
    return () => {
      doc.off("update", onUpdate);
      this.docs.delete(docId);
    };
  }

  /** Waits for everything queued so far to finish. For tests. */
  settled(): Promise<void> {
    return this.work;
  }

  private connect(): void {
    if (this.socket || this.stopped) return;
    this.setStatus("connecting");
    const generation = ++this.generation;
    const live = () => generation === this.generation;
    this.socket = this.connectTo(this.options.url, [SUBPROTOCOL, this.options.token], {
      open: () => {
        if (!live()) return;
        this.opened = true;
        this.retries = 0;
        this.caughtUp = false;
        this.heard();
        this.setStatus("syncing");
        for (const [docId, doc] of this.docs) this.syncDoc(docId, doc);
        this.enqueue(async () => {
          this.send({ type: "pull", after: await this.store.lastSeq() });
          await this.push();
        });
        this.pingLater(generation);
      },
      message: (data) => {
        if (!live()) return;
        this.heard();
        if (data === "pong") return;
        const message = parseServerMessage(data);
        if (message) this.enqueue(() => this.handle(message));
      },
      close: () => {
        if (!live()) return;
        this.drop();
        this.retryLater();
      },
    });
  }

  private async handle(message: ServerMessage): Promise<void> {
    switch (message.type) {
      case "ack":
        await this.store.acknowledge(message.accepted, message.refused);
        for (const id of [...message.accepted, ...message.refused.map((r) => r.id)]) this.inFlight.delete(id);
        await this.push();
        return;
      case "changes":
        await this.store.applyRemote(message.changes);
        this.options.onRemoteChanges?.();
        return;
      case "caught_up":
        this.caughtUp = true;
        await this.push();
        // Only now does the device know of every note and task.
        await this.syncSavedDocs();
        return;
      case "doc_sync": {
        const doc = this.docs.get(message.docId);
        if (!doc) return this.syncSavedDoc(message.docId, fromBase64(message.update), fromBase64(message.stateVector));
        Y.applyUpdate(doc, fromBase64(message.update), FROM_SERVER);
        // Send back whatever the server is missing, such as edits made offline.
        const missing = Y.encodeStateAsUpdate(doc, fromBase64(message.stateVector));
        if (!isEmptyUpdate(missing)) this.send({ type: "doc_update", docId: message.docId, update: toBase64(missing) });
        return;
      }
      case "doc_update": {
        const doc = this.docs.get(message.docId);
        if (doc) Y.applyUpdate(doc, fromBase64(message.update), FROM_SERVER);
        else {
          await this.store.mergeDoc(message.docId, fromBase64(message.update));
          this.options.onRemoteChanges?.();
        }
        return;
      }
      case "error":
        this.options.onError?.(new Error(`the server couldn't read a message: ${message.message}`));
        return;
    }
  }

  // Sends whatever in the outbox isn't already on its way, then works out
  // whether everything is in step.
  private async push(): Promise<void> {
    if (!this.opened) return;
    const waiting = (await this.store.outbox(BATCH_SIZE + this.inFlight.size)).filter((c) => !this.inFlight.has(c.id));
    const batch = waiting.slice(0, BATCH_SIZE);
    if (batch.length > 0) {
      this.send({ type: "push", changes: batch });
      for (const change of batch) this.inFlight.add(change.id);
    }
    this.setStatus(this.caughtUp && this.inFlight.size === 0 ? "synced" : "syncing");
  }

  private syncDoc(docId: string, doc: Y.Doc): void {
    this.send({ type: "doc_sync", docId, stateVector: toBase64(Y.encodeStateVector(doc)) });
  }

  // Every note's and task's words are kept in step, not only the ones
  // open, so words written offline in a note since closed still go, and
  // everyone else's are here to read offline. Those not open are swapped
  // straight from the store.
  private async syncSavedDocs(): Promise<void> {
    for (const docId of await this.store.documentIds()) {
      if (this.docs.has(docId)) continue;
      const saved = await this.store.loadDoc(docId);
      const stateVector = saved ? Y.encodeStateVectorFromUpdate(saved) : EMPTY_STATE_VECTOR;
      this.send({ type: "doc_sync", docId, stateVector: toBase64(stateVector) });
    }
  }

  // Stores what the server sent for a document that isn't open, and sends
  // back whatever the server is missing.
  private async syncSavedDoc(docId: string, update: Uint8Array, serverHas: Uint8Array): Promise<void> {
    const saved = isEmptyUpdate(update) ? await this.store.loadDoc(docId) : await this.store.mergeDoc(docId, update);
    if (!isEmptyUpdate(update)) this.options.onRemoteChanges?.();
    if (!saved) return;
    const missing = Y.diffUpdate(saved, serverHas);
    if (!isEmptyUpdate(missing)) this.send({ type: "doc_update", docId, update: toBase64(missing) });
  }

  private send(message: ClientMessage | "ping"): void {
    this.socket?.send(typeof message === "string" ? message : JSON.stringify(message));
  }

  private heard(): void {
    this.lastHeard = this.now();
  }

  private pingLater(generation: number): void {
    this.cancelPing = this.schedule(PING_EVERY_MS, () => {
      if (generation !== this.generation) return;
      if (this.now() - this.lastHeard > SILENT_LIMIT_MS) {
        // Silent too long: the connection is dead even if it never said so.
        this.drop();
        this.retryLater();
        return;
      }
      this.send("ping");
      this.pingLater(generation);
    });
  }

  // Forgets the current connection. Anything sent but not acknowledged
  // is still in the outbox, and goes again on the next connection.
  private drop(): void {
    this.generation++;
    this.cancelPing?.();
    this.cancelPing = undefined;
    const socket = this.socket;
    this.socket = undefined;
    this.opened = false;
    this.inFlight.clear();
    this.caughtUp = false;
    socket?.close();
  }

  private retryLater(): void {
    if (this.stopped) return;
    this.setStatus("connecting");
    // Doubles each time, up to the limit, with jitter so devices don't all retry at once.
    const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** this.retries) * (0.5 + this.random() / 2);
    this.retries++;
    this.cancelRetry = this.schedule(delay, () => {
      this.cancelRetry = undefined;
      this.connect();
    });
  }

  private enqueue(task: () => Promise<void>): void {
    this.work = this.work.then(task).catch((error: unknown) => this.options.onError?.(error));
  }

  private setStatus(status: SyncStatus): void {
    if (status === this.current) return;
    this.current = status;
    this.options.onStatus?.(status);
  }
}

// An update with no insertions and no deletions encodes as two zero bytes.
// What a device with none of a document has of it.
const EMPTY_STATE_VECTOR = new Uint8Array([0]);

function isEmptyUpdate(update: Uint8Array): boolean {
  return update.length === 2 && update[0] === 0 && update[1] === 0;
}
