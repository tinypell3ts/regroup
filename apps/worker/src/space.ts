import { DurableObject } from "cloudflare:workers";
import * as Y from "yjs";
import { z } from "zod";
import {
  BATCH_SIZE,
  LoggedChange,
  MAX_DOC_BYTES,
  OWNED_TABLES,
  RECHECK_ALL_MS,
  recheckDue,
  SUBPROTOCOL,
  fromBase64,
  judge,
  toBase64,
  parseClientMessage,
  wantedFiles,
  type Change,
  type FileUse,
  type ServerMessage,
} from "@regroup/core";

// One space: the master copy of its data, the log of every change and
// each document's Yjs state, in this object's SQLite, and the WebSockets
// of the devices connected to it. Which changes to take is decided by `judge` in core; this only
// stores them and passes them on.

type Refused = Extract<ServerMessage, { type: "ack" }>["refused"][number];

/** How the Worker tells the object which space it is, and whose session a connection is. */
export const SPACE_ID_HEADER = "X-Regroup-Space";
export const USER_ID_HEADER = "X-Regroup-User";
export const SESSION_HEADER = "X-Regroup-Session";

// Kept with each connection, surviving hibernation: whose it is, the hash
// of its session token, and when the session was last found live with its
// user still a member.
const Attachment = z.object({ userId: z.string(), sessionHash: z.string(), checkedAt: z.number() });
type Attachment = z.infer<typeof Attachment>;

// Closing codes the device sees: its session or membership has ended, or
// the connection predates what's kept with connections and should reconnect.
const SESSION_ENDED = 4001;
const RECONNECT = 1012;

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
    // Who made each row that only its maker may change (comments and
    // reactions), from its first change.
    sql.exec(`CREATE TABLE IF NOT EXISTS row_owner (tbl TEXT NOT NULL, row_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (tbl, row_id))`);
    // Each document's whole Yjs state, every update merged in.
    sql.exec(`CREATE TABLE IF NOT EXISTS doc_state (doc_id TEXT PRIMARY KEY, state BLOB NOT NULL)`);
    // Devices send "ping" to keep the connection open; answering it
    // doesn't wake the object from hibernation.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /**
   * The files this space still wants (see core's `wantedFiles`), worked
   * out from each file's and note's fields as the space has them; or
   * undefined for a space with no history, whose files are never cleared.
   */
  async wantedFiles(now: number): Promise<string[] | undefined> {
    const sql = this.ctx.storage.sql;
    if (sql.exec("SELECT 1 FROM change_log LIMIT 1").toArray().length === 0) return undefined;
    const rows = sql
      .exec<{ tbl: string; row_id: string; field: string; value: string }>(
        `SELECT tbl, row_id, field, value FROM field_version
         WHERE (tbl = 'attachment' AND field IN ('note_id', 'file_hash', 'preview_hash', 'deleted_at'))
            OR (tbl = 'note' AND field = 'deleted_at')
            OR (tbl = 'project' AND field IN ('image_hash', 'image_preview_hash', 'deleted_at'))`,
      )
      .toArray();
    const text = (value: string) => {
      const parsed: unknown = JSON.parse(value);
      return typeof parsed === "string" ? parsed : null;
    };
    const notesDeleted = new Map(rows.filter((r) => r.tbl === "note").map((r) => [r.row_id, text(r.value)]));
    const files = new Map<string, Record<string, string | null>>();
    for (const r of rows.filter((r) => r.tbl === "attachment")) files.set(r.row_id, { ...files.get(r.row_id), [r.field]: text(r.value) });
    const uses: FileUse[] = [...files.values()].map((f) => ({
      fileHash: f["file_hash"] ?? null,
      previewHash: f["preview_hash"] ?? null,
      deletedAt: f["deleted_at"] ?? null,
      noteDeletedAt: notesDeleted.get(f["note_id"] ?? "") ?? null,
    }));
    // A project's photo is wanted like a note's, while the project is.
    const projects = new Map<string, Record<string, string | null>>();
    for (const r of rows.filter((r) => r.tbl === "project")) projects.set(r.row_id, { ...projects.get(r.row_id), [r.field]: text(r.value) });
    for (const p of projects.values()) uses.push({ fileHash: p["image_hash"] ?? null, previewHash: p["image_preview_hash"] ?? null, deletedAt: p["deleted_at"] ?? null, noteDeletedAt: null });
    return [...wantedFiles(uses, now)];
  }

  override async fetch(request: Request): Promise<Response> {
    const spaceId = request.headers.get(SPACE_ID_HEADER);
    const userId = request.headers.get(USER_ID_HEADER);
    const sessionHash = request.headers.get(SESSION_HEADER);
    if (spaceId === null || userId === null || sessionHash === null) return new Response("Whose connection?", { status: 400 });
    if (this.spaceId === undefined) {
      this.ctx.storage.sql.exec("INSERT INTO meta (key, value) VALUES ('space_id', ?)", spaceId);
      this.spaceId = spaceId;
    }
    // Objects are found by the space's id, so this can't happen unless
    // something is badly wrong.
    if (spaceId !== this.spaceId) return new Response("Wrong space", { status: 500 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId, sessionHash, checkedAt: Date.now() } satisfies Attachment);
    // While anyone's connected, every connection is swept now and then, so
    // one that only listens still ends with its session.
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + RECHECK_ALL_MS);
    return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": SUBPROTOCOL } });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const parsed = typeof message === "string" ? parseClientMessage(message) : undefined;
    if (!parsed) return send(ws, { type: "error", message: "not a message" });
    const attachment = Attachment.safeParse(ws.deserializeAttachment()).data;
    if (!attachment) return ws.close(RECONNECT, "reconnect");
    // Edits are only taken from a session that's still live, whose user is
    // still a member; it's checked again when the last check is old.
    if ((parsed.type === "push" || parsed.type === "doc_update") && recheckDue(attachment.checkedAt, Date.now())) {
      if (!(await this.stillAllowed([attachment])).has(attachment.sessionHash)) return ws.close(SESSION_ENDED, "session ended");
      ws.serializeAttachment({ ...attachment, checkedAt: Date.now() } satisfies Attachment);
    }
    switch (parsed.type) {
      case "push":
        return this.push(ws, attachment.userId, parsed.changes);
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

  // The sweep: every connection whose session has ended, or whose user is
  // no longer a member, is closed. It runs again while anyone's connected.
  override async alarm(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    const attached = sockets.map((ws) => ({ ws, attachment: Attachment.safeParse(ws.deserializeAttachment()).data }));
    const allowed = await this.stillAllowed(attached.flatMap(({ attachment }) => (attachment ? [attachment] : [])));
    const now = Date.now();
    for (const { ws, attachment } of attached) {
      if (!attachment) ws.close(RECONNECT, "reconnect");
      else if (!allowed.has(attachment.sessionHash)) ws.close(SESSION_ENDED, "session ended");
      else ws.serializeAttachment({ ...attachment, checkedAt: now } satisfies Attachment);
    }
    if (this.ctx.getWebSockets().length > 0) await this.ctx.storage.setAlarm(now + RECHECK_ALL_MS);
  }

  // The session hashes, of those given, that are still live with their
  // user a member of this space.
  private async stillAllowed(attachments: readonly Attachment[]): Promise<Set<string>> {
    const allowed = new Set<string>();
    const now = Date.now();
    // D1 takes at most 100 bound values in a statement.
    for (let i = 0; i < attachments.length; i += 50) {
      const chunk = attachments.slice(i, i + 50);
      const { results } = await this.env.DB.prepare(
        `SELECT s.token_hash AS hash FROM session s JOIN member m ON m.user_id = s.user_id AND m.space_id = ?
         WHERE s.expires_at > ? AND (${chunk.map(() => "(s.token_hash = ? AND s.user_id = ?)").join(" OR ")})`,
      )
        .bind(this.spaceId ?? "", now, ...chunk.flatMap((a) => [a.sessionHash, a.userId]))
        .all<{ hash: string }>();
      for (const row of results) allowed.add(row.hash);
    }
    return allowed;
  }

  private push(sender: WebSocket, userId: string, changes: readonly Change[]): void {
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
        const owned = OWNED_TABLES.has(change.table);
        const owner = owned
          ? sql.exec<{ user_id: string }>("SELECT user_id FROM row_owner WHERE tbl = ? AND row_id = ?", change.table, change.rowId).toArray()[0]?.user_id
          : undefined;
        const verdict = judge(change, { spaceId: this.spaceId ?? "", userId, now: Date.now(), alreadyLogged, currentHlc: current, owner });

        if (verdict.kind === "refuse") {
          refused.push({ id: change.id, reason: verdict.reason });
          continue;
        }
        accepted.push(change.id);
        if (verdict.kind === "duplicate") continue;
        // Its first change makes whoever sent it the row's owner.
        if (owned && owner === undefined) sql.exec("INSERT INTO row_owner (tbl, row_id, user_id) VALUES (?, ?, ?)", change.table, change.rowId, userId);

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
    // Nothing is stored or passed on that would make the document too big
    // to keep.
    if (merged.byteLength > MAX_DOC_BYTES) return send(sender, { type: "error", message: "the document is too large" });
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
