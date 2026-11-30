import { DurableObject } from "cloudflare:workers";
import * as Y from "yjs";
import {
  BATCH_SIZE,
  LoggedChange,
  SUBPROTOCOL,
  fromBase64,
  judge,
  toBase64,
  parseClientMessage,
  type Change,
  type ServerMessage,
} from "@regroup/core";

// One space: the master copy of its data, the log of every change and
// each document's Yjs state, in this object's SQLite, and the WebSockets
// of the devices connected to it. Which changes to take is decided by `judge` in core; this only
// stores them and passes them on.

type Refused = Extract<ServerMessage, { type: "ack" }>["refused"][number];

/** How the Worker tells the object which space it is. */
export const SPACE_ID_HEADER = "X-Regroup-Space";

export class Space extends DurableObject<Env> {
  // Which space this object is, learnt from the Worker on the first
  // connection and kept, so it's known again after hibernating.
  private spaceId: string | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    this.spaceId = sql.exec<{ value: string }>("SELECT value FROM meta WHERE key = 'space_id'").toArray()[0]?.value;
    sql.exec(`CREATE TABLE IF NOT EXISTS change_log (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      change TEXT NOT NULL
    )`);
    // Each field's current value and the clock reading that set it.
    sql.exec(`CREATE TABLE IF NOT EXISTS field_version (
      tbl TEXT NOT NULL,
      row_id TEXT NOT NULL,
      field TEXT NOT NULL,
      value TEXT NOT NULL,
      hlc TEXT NOT NULL,
      PRIMARY KEY (tbl, row_id, field)
    )`);
    // Each document's whole Yjs state, every update merged in.
    sql.exec(`CREATE TABLE IF NOT EXISTS doc_state (doc_id TEXT PRIMARY KEY, state BLOB NOT NULL)`);
    // Devices send "ping" to keep the connection open; answering it
    // doesn't wake the object from hibernation.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  override async fetch(request: Request): Promise<Response> {
    const spaceId = request.headers.get(SPACE_ID_HEADER);
    if (spaceId === null) return new Response("Which space?", { status: 400 });
    if (this.spaceId === undefined) {
      this.ctx.storage.sql.exec("INSERT INTO meta (key, value) VALUES ('space_id', ?)", spaceId);
      this.spaceId = spaceId;
    }
    // Objects are found by the space's id, so this can't happen unless
    // something is badly wrong.
    if (spaceId !== this.spaceId) return new Response("Wrong space", { status: 500 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": SUBPROTOCOL } });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const parsed = typeof message === "string" ? parseClientMessage(message) : undefined;
    if (!parsed) return send(ws, { type: "error", message: "not a message" });
    switch (parsed.type) {
      case "push":
        return this.push(ws, parsed.changes);
      case "pull":
        return this.pull(ws, parsed.after);
      case "doc_sync":
        return this.docSync(ws, parsed.docId, fromBase64(parsed.stateVector));
      case "doc_update":
        return this.docUpdate(ws, parsed.docId, fromBase64(parsed.update));
    }
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    ws.close(code, reason);
  }

  private push(sender: WebSocket, changes: readonly Change[]): void {
    const sql = this.ctx.storage.sql;
    const accepted: string[] = [];
    const refused: Refused[] = [];
    const logged: LoggedChange[] = [];

    this.ctx.storage.transactionSync(() => {
      for (const change of changes) {
        const alreadyLogged = sql.exec("SELECT 1 FROM change_log WHERE id = ?", change.id).toArray().length > 0;
        const current = sql
          .exec<{ hlc: string }>(
            "SELECT hlc FROM field_version WHERE tbl = ? AND row_id = ? AND field = ?",
            change.table,
            change.rowId,
            change.field,
          )
          .toArray()[0]?.hlc;
        const verdict = judge(change, { spaceId: this.spaceId ?? "", now: Date.now(), alreadyLogged, currentHlc: current });

        if (verdict.kind === "refuse") {
          refused.push({ id: change.id, reason: verdict.reason });
          continue;
        }
        accepted.push(change.id);
        if (verdict.kind === "duplicate") continue;

        if (verdict.wins) {
          sql.exec(
            `INSERT INTO field_version (tbl, row_id, field, value, hlc) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (tbl, row_id, field) DO UPDATE SET value = excluded.value, hlc = excluded.hlc`,
            change.table,
            change.rowId,
            change.field,
            JSON.stringify(change.value),
            change.hlc,
          );
        }
        const [row] = sql
          .exec<{ seq: number }>("INSERT INTO change_log (id, change) VALUES (?, ?) RETURNING seq", change.id, JSON.stringify(change))
          .toArray();
        if (row) logged.push({ seq: row.seq, change });
      }
    });

    send(sender, { type: "ack", accepted, refused });
    if (logged.length === 0) return;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== sender) send(ws, { type: "changes", changes: logged });
    }
  }

  private loadDoc(docId: string): Uint8Array {
    const [row] = this.ctx.storage.sql.exec<{ state: ArrayBuffer }>("SELECT state FROM doc_state WHERE doc_id = ?", docId).toArray();
    return row ? new Uint8Array(row.state) : EMPTY_UPDATE;
  }

  // Replies with what the device is missing, and what the server has, so
  // the device can send back what the server is missing.
  private docSync(ws: WebSocket, docId: string, stateVector: Uint8Array): void {
    const stored = this.loadDoc(docId);
    try {
      send(ws, {
        type: "doc_sync",
        docId,
        update: toBase64(Y.diffUpdate(stored, stateVector)),
        stateVector: toBase64(Y.encodeStateVectorFromUpdate(stored)),
      });
    } catch (error) {
      sendReadError(ws, error);
    }
  }

  // Merges a device's edits into the stored state and passes them on.
  private docUpdate(sender: WebSocket, docId: string, update: Uint8Array): void {
    let merged: Uint8Array;
    try {
      merged = Y.mergeUpdates([this.loadDoc(docId), update]);
    } catch (error) {
      return sendReadError(sender, error);
    }
    this.ctx.storage.sql.exec(
      "INSERT INTO doc_state (doc_id, state) VALUES (?, ?) ON CONFLICT (doc_id) DO UPDATE SET state = excluded.state",
      docId,
      merged,
    );
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== sender) send(ws, { type: "doc_update", docId, update: toBase64(update) });
    }
  }

  private pull(ws: WebSocket, after: number): void {
    let upTo = after;
    for (;;) {
      const rows = this.ctx.storage.sql
        .exec<{ seq: number; change: string }>(
          "SELECT seq, change FROM change_log WHERE seq > ? ORDER BY seq LIMIT ?",
          upTo,
          BATCH_SIZE,
        )
        .toArray();
      if (rows.length === 0) break;
      const changes = rows.map((row) => LoggedChange.parse({ seq: row.seq, change: JSON.parse(row.change) }));
      send(ws, { type: "changes", changes });
      upTo = changes[changes.length - 1]?.seq ?? upTo;
      if (rows.length < BATCH_SIZE) break;
    }
    send(ws, { type: "caught_up", upTo });
  }
}

// Yjs merges and diffs updates without building the document, so the
// object never holds more than the stored update in memory.
const EMPTY_UPDATE = new Uint8Array([0, 0]);

function sendReadError(ws: WebSocket, error: unknown): void {
  send(ws, { type: "error", message: `not a Yjs update: ${String(error)}` });
}

function send(ws: WebSocket, message: ServerMessage): void {
  ws.send(JSON.stringify(message));
}
