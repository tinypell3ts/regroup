import { z } from "zod";
import { fromBase64, toBase64 } from "./bytes";
import { Change, SCHEMA_VERSION, type FieldValue } from "./change";
import { decode, encode, receive, start, tick, type Hlc } from "./hlc";
import { uuidv7 } from "./id";
import type { Refusal } from "./judge";
import type { LoggedChange } from "./protocol";

// A device's own copy of its space, in SQLite. The UI reads and writes
// only this; sync moves changes in and out through the outbox.
//
// The SQL runs through `Sql`, so the same code runs against the app's
// SQLite (through the Tauri shell) and Bun's (in tests).

export type SqlValue = string | number | boolean | null;
export type Statement = Readonly<{ sql: string; params: readonly SqlValue[] }>;

export interface Sql {
  /** Runs every statement in one transaction: all of them happen, or none. */
  batch(statements: readonly Statement[]): Promise<void>;
  select(sql: string, params?: readonly SqlValue[]): Promise<Record<string, unknown>[]>;
}

// The tables and fields that sync. A change to anything else (from a
// newer schema, say) is skipped, and nothing outside this list is ever
// put into SQL as a name.
export const SYNCED_FIELDS = {
  item: ["title", "status", "deleted_at"],
} as const satisfies Record<string, readonly string[]>;
export type SyncedTable = keyof typeof SYNCED_FIELDS;

// Every synced table has these, set by the statement that applies a
// change to a row: created_* from its earliest change, updated_* from its
// latest, so changes arriving in any order give every device the same
// values. *_hlc are the readings they came from.
export const COMMON_COLUMNS = ["created_hlc", "created_at", "created_by", "updated_hlc", "updated_at", "updated_by"] as const;

// Each entry upgrades the schema by one version. Never edit one that has
// shipped: add another.
export const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE item (id TEXT PRIMARY KEY, title TEXT, status TEXT, deleted_at TEXT)`,
    // Each field's clock reading: the change that set its current value.
    `CREATE TABLE field_version (
      tbl TEXT NOT NULL, row_id TEXT NOT NULL, field TEXT NOT NULL, hlc TEXT NOT NULL,
      PRIMARY KEY (tbl, row_id, field)
    )`,
    // Changes made here that the server hasn't acknowledged, oldest first.
    `CREATE TABLE outbox (id TEXT PRIMARY KEY, change TEXT NOT NULL, refused TEXT)`,
  ],
  [
    // Each document's whole Yjs state, base64 encoded. Documents need no
    // outbox: on connecting, the device and the server swap whatever the
    // other is missing.
    `CREATE TABLE doc_state (doc_id TEXT PRIMARY KEY, state TEXT NOT NULL)`,
  ],
  // When each row was made and last changed, and by whom: worked out from
  // its changes rather than synced (`COMMON_COLUMNS`).
  COMMON_COLUMNS.map((column) => `ALTER TABLE item ADD COLUMN ${column} TEXT`),
];

// An item's status, as stored. Blocked isn't one: it's worked out from dependencies.
export const ITEM_STATUSES = ["backlog", "todo", "in_progress", "done", "cancelled"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const Item = z.object({ id: z.string(), title: z.string().nullable(), status: z.string().nullable() });
export type Item = z.infer<typeof Item>;

const isSynced = (table: string, field: string): table is SyncedTable =>
  (SYNCED_FIELDS as Record<string, readonly string[]>)[table]?.includes(field) === true;

// The statements that merge one change into the tables: the field's clock
// moves only to a later reading, and the row's value changes only if this
// change now owns the field. Encoded readings compare as text in clock
// order, so SQLite applies the same rule as `wins`. The same statement
// moves the row's created_* earlier or updated_* later.
function applyStatements(change: Change): Statement[] {
  const reading = decode(change.hlc);
  if (!isSynced(change.table, change.field) || !reading) return [];
  const { table, rowId, field, value, hlc, userId } = change;
  const at = new Date(reading.wall).toISOString();
  const earlier = "created_hlc IS NULL OR excluded.created_hlc < created_hlc";
  const later = "updated_hlc IS NULL OR excluded.updated_hlc > updated_hlc";
  return [
    {
      sql: `INSERT INTO field_version (tbl, row_id, field, hlc) VALUES (?, ?, ?, ?)
            ON CONFLICT (tbl, row_id, field) DO UPDATE SET hlc = excluded.hlc WHERE excluded.hlc > field_version.hlc`,
      params: [table, rowId, field, hlc],
    },
    {
      sql: `INSERT INTO ${table} (id, ${field}, created_hlc, created_at, created_by, updated_hlc, updated_at, updated_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
              ${field} = CASE WHEN (SELECT hlc FROM field_version WHERE tbl = ? AND row_id = ? AND field = ?) = excluded.updated_hlc
                THEN excluded.${field} ELSE ${field} END,
              created_hlc = CASE WHEN ${earlier} THEN excluded.created_hlc ELSE created_hlc END,
              created_at = CASE WHEN ${earlier} THEN excluded.created_at ELSE created_at END,
              created_by = CASE WHEN ${earlier} THEN excluded.created_by ELSE created_by END,
              updated_hlc = CASE WHEN ${later} THEN excluded.updated_hlc ELSE updated_hlc END,
              updated_at = CASE WHEN ${later} THEN excluded.updated_at ELSE updated_at END,
              updated_by = CASE WHEN ${later} THEN excluded.updated_by ELSE updated_by END`,
      params: [rowId, value, hlc, at, userId, hlc, at, userId, table, rowId, field],
    },
  ];
}

// Keeps the larger of the stored and the new value: clock readings
// compare as text, sequence numbers as numbers.
const saveClock = (clock: Hlc): Statement => ({
  sql: `INSERT INTO meta (key, value) VALUES ('clock', ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE excluded.value > meta.value`,
  params: [encode(clock)],
});
const saveLastSeq = (seq: number): Statement => ({
  sql: `INSERT INTO meta (key, value) VALUES ('last_seq', ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value
        WHERE CAST(excluded.value AS INTEGER) > CAST(meta.value AS INTEGER)`,
  params: [String(seq)],
});

async function migrate(sql: Sql): Promise<void> {
  const [row] = await sql.select("PRAGMA user_version");
  const current = Number(row?.["user_version"] ?? 0);
  for (let version = current + 1; version <= MIGRATIONS.length; version++) {
    const statements = (MIGRATIONS[version - 1] ?? []).map((s) => ({ sql: s, params: [] }));
    await sql.batch([...statements, { sql: `PRAGMA user_version = ${version}`, params: [] }]);
  }
}

async function readMeta(sql: Sql, key: string): Promise<string | undefined> {
  const [row] = await sql.select("SELECT value FROM meta WHERE key = ?", [key]);
  const value = row?.["value"];
  return typeof value === "string" ? value : undefined;
}

export class LocalStore {
  private constructor(
    private readonly sql: Sql,
    private readonly spaceId: string,
    private readonly userId: string,
    private clock: Hlc,
    private readonly now: () => number,
  ) {}

  /** Opens the store, bringing its schema up to date and giving the device an id on first use. */
  static async open(
    sql: Sql,
    options: { spaceId: string; userId: string; now?: () => number },
  ): Promise<LocalStore> {
    await migrate(sql);
    let deviceId = await readMeta(sql, "device_id");
    if (!deviceId) {
      deviceId = uuidv7();
      await sql.batch([{ sql: "INSERT INTO meta (key, value) VALUES ('device_id', ?)", params: [deviceId] }]);
    }
    const saved = await readMeta(sql, "clock");
    const clock = (saved && decode(saved)) || start(deviceId);
    return new LocalStore(sql, options.spaceId, options.userId, clock, options.now ?? Date.now);
  }

  get deviceId(): string {
    return this.clock.node;
  }

  /** Creates a row and returns its id. */
  async create(table: SyncedTable, fields: Readonly<Record<string, FieldValue>>): Promise<string> {
    const rowId = uuidv7(this.now());
    await this.edit(table, rowId, fields);
    return rowId;
  }

  /** Changes fields of a row: saved locally and queued to send, in one transaction. */
  async edit(table: SyncedTable, rowId: string, fields: Readonly<Record<string, FieldValue>>): Promise<Change[]> {
    for (const field of Object.keys(fields)) {
      if (!isSynced(table, field)) throw new Error(`${table}.${field} isn't a synced field`);
    }
    this.clock = tick(this.clock, this.now());
    const reading = encode(this.clock);
    const changes = Object.entries(fields).map(([field, value]) =>
      Change.parse({
        id: uuidv7(this.now()),
        spaceId: this.spaceId,
        table,
        rowId,
        field,
        value,
        hlc: reading,
        userId: this.userId,
        schemaVersion: SCHEMA_VERSION,
      }),
    );
    await this.sql.batch([
      ...changes.flatMap(applyStatements),
      ...changes.map((c) => ({ sql: "INSERT INTO outbox (id, change) VALUES (?, ?)", params: [c.id, JSON.stringify(c)] })),
      saveClock(this.clock),
    ]);
    return changes;
  }

  /** Merges changes from the server and records how far through its log this device is. */
  async applyRemote(logged: readonly LoggedChange[]): Promise<void> {
    if (logged.length === 0) return;
    for (const { change } of logged) {
      const reading = decode(change.hlc);
      if (reading) this.clock = receive(this.clock, reading, this.now());
    }
    const lastSeq = Math.max(...logged.map((l) => l.seq));
    await this.sql.batch([...logged.flatMap((l) => applyStatements(l.change)), saveClock(this.clock), saveLastSeq(lastSeq)]);
  }

  /** Changes waiting to be sent, oldest first, leaving out any the server refused. */
  async outbox(limit = 500): Promise<Change[]> {
    const rows = await this.sql.select("SELECT change FROM outbox WHERE refused IS NULL ORDER BY rowid LIMIT ?", [limit]);
    return rows.map((row) => Change.parse(JSON.parse(String(row["change"]))));
  }

  /** Removes what the server accepted from the outbox, and marks what it refused. */
  async acknowledge(accepted: readonly string[], refused: readonly { id: string; reason: Refusal }[]): Promise<void> {
    await this.sql.batch([
      ...accepted.map((id) => ({ sql: "DELETE FROM outbox WHERE id = ?", params: [id] })),
      ...refused.map(({ id, reason }) => ({ sql: "UPDATE outbox SET refused = ? WHERE id = ?", params: [reason, id] })),
    ]);
  }

  /** The last sequence number of the server's log this device has, or 0. */
  async lastSeq(): Promise<number> {
    return Number((await readMeta(this.sql, "last_seq")) ?? 0);
  }

  /** A document's saved Yjs state, or undefined if it has none yet. */
  async loadDoc(docId: string): Promise<Uint8Array | undefined> {
    const [row] = await this.sql.select("SELECT state FROM doc_state WHERE doc_id = ?", [docId]);
    const state = row?.["state"];
    return typeof state === "string" ? fromBase64(state) : undefined;
  }

  /** Saves a document's whole Yjs state, replacing what was saved. */
  async saveDoc(docId: string, state: Uint8Array): Promise<void> {
    await this.sql.batch([
      {
        sql: "INSERT INTO doc_state (doc_id, state) VALUES (?, ?) ON CONFLICT (doc_id) DO UPDATE SET state = excluded.state",
        params: [docId, toBase64(state)],
      },
    ]);
  }

  async items(): Promise<Item[]> {
    const rows = await this.sql.select("SELECT id, title, status FROM item WHERE deleted_at IS NULL ORDER BY id");
    return rows.map((row) => Item.parse(row));
  }
}
