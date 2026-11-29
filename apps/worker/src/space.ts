import { DurableObject } from "cloudflare:workers";
import {
  BATCH_SIZE,
  LoggedChange,
  SUBPROTOCOL,
  judge,
  parseClientMessage,
  type Change,
  type ServerMessage,
} from "@tiny-planner/core";

// One space: the master copy of its data and the log of every change,
// in this object's SQLite, and the WebSockets of the devices connected to
// it. Which changes to take is decided by `judge` in core; this only
// stores them and passes them on.

type Refused = Extract<ServerMessage, { type: "ack" }>["refused"][number];

export class Space extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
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
    // Devices send "ping" to keep the connection open; answering it
    // doesn't wake the object from hibernation.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  override async fetch(): Promise<Response> {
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
      case "doc_update":
        return send(ws, { type: "error", message: "this server doesn't store documents" });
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
        // Until spaces exist, the object serves the one space.
        const verdict = judge(change, { spaceId: this.env.DEV_SPACE_ID, now: Date.now(), alreadyLogged, currentHlc: current });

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

function send(ws: WebSocket, message: ServerMessage): void {
  ws.send(JSON.stringify(message));
}
