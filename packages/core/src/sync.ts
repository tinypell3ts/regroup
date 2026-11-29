import { BATCH_SIZE, SUBPROTOCOL, parseServerMessage, type ClientMessage, type ServerMessage } from "./protocol";
import type { LocalStore } from "./store";

// Keeps a device's local store in step with its space's Durable Object
// over one WebSocket: sends the outbox and applies what comes back. The
// UI never waits on it.

export type SyncStatus =
  // Not connected: nothing is sent until it's started again.
  | "offline"
  // Opening the connection.
  | "connecting"
  // Connected, with changes still going one way or the other.
  | "syncing"
  // Connected, caught up, and nothing waiting to send.
  | "synced";

export type SocketEvents = Readonly<{ open(): void; message(data: string): void; close(): void }>;
export type Socket = Readonly<{ send(data: string): void; close(): void }>;
export type Connect = (url: string, protocols: string[], on: SocketEvents) => Socket;

export const webSocketConnect: Connect = (url, protocols, on) => {
  const ws = new WebSocket(url, protocols);
  ws.addEventListener("open", () => on.open());
  ws.addEventListener("message", (event) => on.message(String(event.data)));
  // A failed connection also fires close, which is what reconnects.
  ws.addEventListener("close", () => on.close());
  return { send: (data) => ws.send(data), close: () => ws.close() };
};

export type SyncOptions = Readonly<{
  /** The space's sync address, such as `ws://127.0.0.1:8787/spaces/<id>/sync`. */
  url: string;
  token: string;
  connect?: Connect;
  onStatus?: (status: SyncStatus) => void;
  /** Changes from another device were applied: the UI should read the store again. */
  onRemoteChanges?: () => void;
  onError?: (error: unknown) => void;
}>;

export class SyncClient {
  private socket: Socket | undefined;
  // Bumped whenever a connection is dropped, so a dead socket's late
  // events are ignored.
  private generation = 0;
  private caughtUp = false;
  private readonly inFlight = new Set<string>();
  // Every message and push runs in order, one at a time.
  private work: Promise<void> = Promise.resolve();
  private current: SyncStatus = "offline";

  private readonly connectTo: Connect;

  constructor(
    private readonly store: LocalStore,
    private readonly options: SyncOptions,
  ) {
    this.connectTo = options.connect ?? webSocketConnect;
  }

  get status(): SyncStatus {
    return this.current;
  }

  /** Connects. */
  start(): void {
    this.connect();
  }

  /** Disconnects and stays offline. Edits keep queueing in the outbox. */
  stop(): void {
    this.drop();
    this.setStatus("offline");
  }

  /** Something was edited locally: send it if connected. */
  changed(): void {
    this.enqueue(() => this.push());
  }

  /** Waits for everything queued so far to finish. For tests. */
  settled(): Promise<void> {
    return this.work;
  }

  private connect(): void {
    if (this.socket) return;
    this.setStatus("connecting");
    const generation = ++this.generation;
    const live = () => generation === this.generation;
    this.socket = this.connectTo(this.options.url, [SUBPROTOCOL, this.options.token], {
      open: () => {
        if (!live()) return;
        this.caughtUp = false;
        this.setStatus("syncing");
        this.enqueue(async () => {
          this.send({ type: "pull", after: await this.store.lastSeq() });
          await this.push();
        });
      },
      message: (data) => {
        if (!live()) return;
        if (data === "pong") return;
        const message = parseServerMessage(data);
        if (message) this.enqueue(() => this.handle(message));
      },
      close: () => {
        if (!live()) return;
        this.drop();
        this.setStatus("offline");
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
        return;
      case "error":
        this.options.onError?.(new Error(`the server couldn't read a message: ${message.message}`));
        return;
    }
  }

  // Sends whatever in the outbox isn't already on its way, then works out
  // whether everything is in step.
  private async push(): Promise<void> {
    if (!this.socket) return;
    const waiting = (await this.store.outbox(BATCH_SIZE + this.inFlight.size)).filter((c) => !this.inFlight.has(c.id));
    const batch = waiting.slice(0, BATCH_SIZE);
    if (batch.length > 0) {
      this.send({ type: "push", changes: batch });
      for (const change of batch) this.inFlight.add(change.id);
    }
    this.setStatus(this.caughtUp && this.inFlight.size === 0 ? "synced" : "syncing");
  }

  private send(message: ClientMessage): void {
    this.socket?.send(JSON.stringify(message));
  }

  // Forgets the current connection. Anything sent but not acknowledged
  // is still in the outbox, and goes again on the next connection.
  private drop(): void {
    this.generation++;
    const socket = this.socket;
    this.socket = undefined;
    this.inFlight.clear();
    this.caughtUp = false;
    socket?.close();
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
