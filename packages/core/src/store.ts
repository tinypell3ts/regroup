import * as Y from "yjs";
import { z } from "zod";
import { fromBase64, toBase64 } from "./bytes";
import { Change, SCHEMA_VERSION, type FieldValue } from "./change";
import { StoredDate } from "./dates";
import { decode, encode, receive, start, tick, type Hlc } from "./hlc";
import { uuidv7 } from "./id";
import { KEEP_DELETED_MS, MAX_FILE_BYTES, isFileHash } from "./files";
import { previewOf } from "./preview";
import { keyBetween, moveTo, placeAt } from "./sortkey";
import { wouldLoop, type Dependency, type Task } from "./schedule";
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
  project: ["title", "status", "sort_key", "deleted_at", "start_date", "target_date", "image_hash", "image_preview_hash", "kind"],
  item: ["title", "status", "deleted_at", "project_id", "parent_item_id", "priority", "sort_key", "start_date", "due_date", "is_milestone", "assignee_id"],
  label: ["name", "color", "deleted_at"],
  // An item's labels: one row per item and label. Two devices adding the
  // same label offline make two rows, which read as one.
  item_label: ["item_id", "label_id", "deleted_at"],
  // An item waiting on another: blocked can't start before blocker is due.
  // A link table, like item_label, so links made offline on two devices
  // both survive, and the same link made twice reads as one.
  item_dependency: ["blocker_id", "blocked_id", "deleted_at"],
  // A project waiting on another, the same way.
  project_dependency: ["blocker_id", "blocked_id", "deleted_at"],
  // Everything kept that isn't a task: a card of words (a Yjs document
  // named by the note's id), a link and its page's title and picture. In
  // a project, or the Inbox; in one of the project's sections, or none.
  note: ["title", "project_id", "section_id", "link_url", "link_title", "link_image", "sort_key", "deleted_at"],
  note_section: ["project_id", "name", "sort_key", "deleted_at"],
  // A note linked to a task, as a link table.
  note_item: ["note_id", "item_id", "deleted_at"],
  section_item: ["section_id", "item_id", "deleted_at"],
  attachment: ["note_id", "file_hash", "name", "mime", "size", "preview_hash", "sort_key", "deleted_at"],
  comment: ["owner_type", "owner_id", "body", "deleted_at"],
  reaction: ["owner_type", "owner_id", "emoji", "deleted_at"],
  // A task someone picked to do on a day: who picked it is the row's
  // created_by, so each person's Today is their own while everyone in the
  // space can see it.
  today_pick: ["item_id", "day", "deleted_at"],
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
  [
    `CREATE TABLE project (id TEXT PRIMARY KEY, title TEXT, status TEXT, sort_key TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `ALTER TABLE item ADD COLUMN project_id TEXT`,
    `ALTER TABLE item ADD COLUMN parent_item_id TEXT`,
    `ALTER TABLE item ADD COLUMN priority INTEGER`,
    `ALTER TABLE item ADD COLUMN sort_key TEXT`,
    `CREATE INDEX item_by_project ON item (project_id, parent_item_id)`,
    `CREATE TABLE label (id TEXT PRIMARY KEY, name TEXT, color TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE TABLE item_label (id TEXT PRIMARY KEY, item_id TEXT, label_id TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX item_label_by_item ON item_label (item_id, label_id)`,
  ],
  // Schema version 2: dates, as YYYY-MM-DD text, and milestones (a single
  // day, its due date).
  [
    `ALTER TABLE item ADD COLUMN start_date TEXT`,
    `ALTER TABLE item ADD COLUMN due_date TEXT`,
    `ALTER TABLE item ADD COLUMN is_milestone INTEGER`,
    `ALTER TABLE project ADD COLUMN start_date TEXT`,
    `ALTER TABLE project ADD COLUMN target_date TEXT`,
  ],
  // Schema version 3: dependencies between items.
  [
    `CREATE TABLE item_dependency (id TEXT PRIMARY KEY, blocker_id TEXT, blocked_id TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX item_dependency_by_blocked ON item_dependency (blocked_id, blocker_id)`,
    `CREATE INDEX item_dependency_by_blocker ON item_dependency (blocker_id)`,
  ],
  // Schema version 4: dependencies between projects.
  [
    `CREATE TABLE project_dependency (id TEXT PRIMARY KEY, blocker_id TEXT, blocked_id TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX project_dependency_by_blocked ON project_dependency (blocked_id, blocker_id)`,
    `CREATE INDEX project_dependency_by_blocker ON project_dependency (blocker_id)`,
  ],
  // Schema version 5: notes, their sections, and tasks linked to notes and sections.
  [
    `CREATE TABLE note (id TEXT PRIMARY KEY, title TEXT, project_id TEXT, section_id TEXT, link_url TEXT, link_title TEXT, link_image TEXT, sort_key TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX note_by_project ON note (project_id, section_id)`,
    `CREATE TABLE note_section (id TEXT PRIMARY KEY, project_id TEXT, name TEXT, sort_key TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX note_section_by_project ON note_section (project_id)`,
    `CREATE TABLE note_item (id TEXT PRIMARY KEY, note_id TEXT, item_id TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX note_item_by_note ON note_item (note_id, item_id)`,
    `CREATE INDEX note_item_by_item ON note_item (item_id)`,
    `CREATE TABLE section_item (id TEXT PRIMARY KEY, section_id TEXT, item_id TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX section_item_by_section ON section_item (section_id, item_id)`,
    `CREATE INDEX section_item_by_item ON section_item (item_id)`,
  ],
  // Schema version 6: photos and files on notes.
  [
    `CREATE TABLE attachment (id TEXT PRIMARY KEY, note_id TEXT, file_hash TEXT, name TEXT, mime TEXT, size INTEGER, preview_hash TEXT, sort_key TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX attachment_by_note ON attachment (note_id)`,
    // Files kept on this device that the server hasn't got yet, and why
    // it refused one, if it did. Local only: never synced.
    `CREATE TABLE file_upload (hash TEXT PRIMARY KEY, refused TEXT)`,
  ],
  // Schema version 7: comments on tasks and notes, and reactions.
  [
    `CREATE TABLE comment (id TEXT PRIMARY KEY, owner_type TEXT, owner_id TEXT, body TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX comment_by_owner ON comment (owner_type, owner_id)`,
    `CREATE TABLE reaction (id TEXT PRIMARY KEY, owner_type TEXT, owner_id TEXT, emoji TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX reaction_by_owner ON reaction (owner_type, owner_id)`,
  ],
  [
    // The latest comment seen on each task or note, on this device, so
    // others' newer ones can be marked as new. Local only: never synced.
    `CREATE TABLE seen (owner_type TEXT NOT NULL, owner_id TEXT NOT NULL, hlc TEXT NOT NULL, PRIMARY KEY (owner_type, owner_id))`,
  ],
  // Schema version 8: a project's photo, by its hash and its preview's.
  [`ALTER TABLE project ADD COLUMN image_hash TEXT`, `ALTER TABLE project ADD COLUMN image_preview_hash TEXT`],
  // Schema version 9: whether a project is an area, kept up with and never finished.
  [`ALTER TABLE project ADD COLUMN kind TEXT`],
  // Schema version 10: who's doing a task, by their account's id, or nobody.
  [`ALTER TABLE item ADD COLUMN assignee_id TEXT`],
  // Schema version 11: the tasks each person picked to do on a day.
  [
    `CREATE TABLE today_pick (id TEXT PRIMARY KEY, item_id TEXT, day TEXT, deleted_at TEXT, ${COMMON_COLUMNS.map((c) => `${c} TEXT`).join(", ")})`,
    `CREATE INDEX today_pick_by_day ON today_pick (day)`,
  ],
];

// An item's status, as stored. Blocked isn't one: it's worked out from dependencies.
// There's no cancelled: something you won't do is deleted. An item or
// project cancelled before that, or by a device on an older version,
// reads as done.
export const ITEM_STATUSES = ["backlog", "todo", "in_progress", "done"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** Why a space's last area or project can't be deleted. */
export const LAST_PROJECT = "a space needs at least one area or project";

/** The status an item shows as: cancelled as done, and anything unknown as none. */
export function shownItemStatus(status: string | null): ItemStatus | null {
  if (status === "cancelled") return "done";
  return ITEM_STATUSES.find((s) => s === status) ?? null;
}

/** An item as the scheduling and timeline rules see it. */
export function taskOf(item: Item): Task {
  return { id: item.id, startDate: item.startDate, dueDate: item.dueDate, isMilestone: item.isMilestone, finished: isFinished(item.status) };
}

/** A project as the scheduling and timeline rules see it: from its start to its finish-by date, finished once it's done. */
export function projectTaskOf(project: Project): Task {
  return { id: project.id, startDate: project.startDate, dueDate: project.targetDate, isMilestone: false, finished: shownProjectStatus(project.status) === "completed" };
}

/** Whether an item with this status is finished with: done (or cancelled, from before it was dropped). */
export function isFinished(status: string | null): boolean {
  return status === "done" || status === "cancelled";
}

export const PROJECT_STATUSES = ["planned", "in_progress", "paused", "completed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

// A project has a finish line; an area (everyday life, the kids, the home)
// is kept up with and never finished, so it has no status, dates or links
// of its own. Both live in the project table, so turning one into the
// other is a change to one field, and what an area doesn't use stays
// stored, to come back if it's a project again.
export const PROJECT_KINDS = ["project", "area"] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

/** What a project is: an area, or (for anything else, such as a row from before areas) a project. */
export function shownProjectKind(kind: string | null): ProjectKind {
  return kind === "area" ? "area" : "project";
}

/** The status a project shows as: cancelled as done (completed), and anything unknown as none. */
export function shownProjectStatus(status: string | null): ProjectStatus | null {
  if (status === "cancelled") return "completed";
  return PROJECT_STATUSES.find((s) => s === status) ?? null;
}

// Stored as numbers so they sort: no priority, then most to least urgent.
export const PRIORITIES = { none: 0, urgent: 1, high: 2, medium: 3, low: 4 } as const;

const text = z.string().nullable();

// Booleans are stored as 1 and 0 (SQLite has no booleans).
const flag = z.unknown().transform((value) => value === 1 || value === true);

export const Item = z
  .object({
    id: z.string(),
    title: text,
    status: text,
    project_id: text,
    parent_item_id: text,
    priority: z.number().nullable(),
    sort_key: text,
    start_date: StoredDate,
    due_date: StoredDate,
    is_milestone: flag,
    assignee_id: text,
  })
  .transform((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    projectId: r.project_id,
    parentItemId: r.parent_item_id,
    priority: r.priority,
    sortKey: r.sort_key,
    startDate: r.start_date,
    dueDate: r.due_date,
    /** A single day: its due date. */
    isMilestone: r.is_milestone,
    /** Who's doing it, by account id, as stored; `assigneeOf` says who that is now. */
    assigneeId: r.assignee_id,
  }));
export type Item = z.output<typeof Item>;

export const Project = z
  .object({ id: z.string(), title: text, status: text, sort_key: text, start_date: StoredDate, target_date: StoredDate, image_hash: text, image_preview_hash: text, kind: text })
  .transform((r) => ({
    id: r.id,
    title: r.title,
    kind: shownProjectKind(r.kind),
    status: r.status,
    sortKey: r.sort_key,
    startDate: r.start_date,
    targetDate: r.target_date,
    /** Its photo, by hash, and the photo's preview; null for none. */
    imageHash: r.image_hash,
    imagePreviewHash: r.image_preview_hash,
  }));
export type Project = z.output<typeof Project>;

export const Note = z
  .object({ id: z.string(), title: text, project_id: text, section_id: text, link_url: text, link_title: text, link_image: text, sort_key: text })
  .transform((r) => ({
    id: r.id,
    title: r.title,
    /** Null: in the Inbox. */
    projectId: r.project_id,
    /** Null: unsorted. */
    sectionId: r.section_id,
    linkUrl: r.link_url,
    linkTitle: r.link_title,
    linkImage: r.link_image,
    sortKey: r.sort_key,
  }));
export type Note = z.output<typeof Note>;
const NOTE_COLUMNS = "id, title, project_id, section_id, link_url, link_title, link_image, sort_key";

export const NoteSection = z
  .object({ id: z.string(), project_id: text, name: text, sort_key: text })
  .transform((r) => ({ id: r.id, projectId: r.project_id, name: r.name, sortKey: r.sort_key }));
export type NoteSection = z.output<typeof NoteSection>;

export const Attachment = z
  .object({ id: z.string(), note_id: text, file_hash: text, name: text, mime: text, size: z.number().nullable(), preview_hash: text, sort_key: text })
  .transform((r) => ({
    id: r.id,
    noteId: r.note_id,
    /** The file, by the SHA-256 hash of its content. */
    fileHash: r.file_hash,
    name: r.name,
    mime: r.mime,
    size: r.size,
    /** A small picture of a photo, by its hash; null for other files. */
    previewHash: r.preview_hash,
    sortKey: r.sort_key,
  }));
export type Attachment = z.output<typeof Attachment>;
const ATTACHMENT_COLUMNS = "id, note_id, file_hash, name, mime, size, preview_hash, sort_key";

/** A file being attached to a note. */
export type NewAttachment = { hash: string; name: string; mime: string; size: number; previewHash?: string };

/** What a comment can be on, and what a reaction can be on. */
export type Commentable = "item" | "note";
export type Reactable = Commentable | "comment";

/** The reactions there are, to tap. */
export const REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "🙏"] as const;
export type ReactionEmoji = (typeof REACTIONS)[number];

/** As long as a comment may be. */
export const MAX_COMMENT = 10_000;

export const Comment = z
  .object({ id: z.string(), body: text, created_by: text, created_at: text, updated_at: text })
  .transform((r) => ({ id: r.id, body: r.body ?? "", writtenBy: r.created_by, writtenAt: r.created_at, changedAt: r.updated_at }));
export type Comment = z.output<typeof Comment>;

/** Reactions on one thing: each emoji used, how many, and whether one's yours. */
export type Reactions = { emoji: ReactionEmoji; count: number; mine: boolean }[];

export const Label = z.object({ id: z.string(), name: text, color: text });
export type Label = z.infer<typeof Label>;

const TodayPickRow = z
  .object({ id: z.string(), item_id: z.string(), day: StoredDate, created_by: text })
  .transform((r) => ({ id: r.id, itemId: r.item_id, day: r.day, by: r.created_by }));
/** A task someone picked for a day; `by` is who. */
export type TodayPick = { id: string; itemId: string; day: string; by: string | null };

// Something in the Trash: a deleted project, or a deleted item that isn't
// inside something deleted already (its project, or its parent), so each
// thing shows once and restoring it brings back what's inside.
export const Trashed = z
  .object({ kind: z.enum(["project", "item", "note"]), id: z.string(), title: text, deleted_at: z.string(), project_title: text, parent_title: text, is_area: flag })
  .transform((r) => ({
    kind: r.kind,
    /** A deleted project that's an area. */
    isArea: r.is_area,
    id: r.id,
    title: r.title,
    deletedAt: r.deleted_at,
    /** For an item: its project's title, if it has one. */
    projectTitle: r.project_title,
    /** For a subtask: its parent's title. */
    parentTitle: r.parent_title,
  }));
export type Trashed = z.output<typeof Trashed>;

const ITEM_COLUMNS = "id, title, status, project_id, parent_item_id, priority, sort_key, start_date, due_date, is_milestone, assignee_id";
// The order rows show in: by sort key, then id, with rows without a key last (as compareBySortKey).
const BY_SORT_KEY = "ORDER BY sort_key IS NULL, sort_key, id";

// What can wait on what: for each kind of thing, its table of links and
// the table of the things linked. Only these names ever go into its SQL.
const LINKS = {
  item: { links: "item_dependency", rows: "item" },
  project: { links: "project_dependency", rows: "project" },
} as const satisfies Record<string, { links: SyncedTable; rows: SyncedTable }>;
export type Linkable = keyof typeof LINKS;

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

/**
 * Brings a database's schema up to date: each migration not yet run, in
 * order, each in one transaction with the version it reaches, tracked in
 * SQLite's user_version.
 */
export async function migrate(sql: Sql, migrations: readonly (readonly string[])[]): Promise<void> {
  const [row] = await sql.select("PRAGMA user_version");
  const current = Number(row?.["user_version"] ?? 0);
  for (let version = current + 1; version <= migrations.length; version++) {
    const statements = (migrations[version - 1] ?? []).map((s) => ({ sql: s, params: [] }));
    await sql.batch([...statements, { sql: `PRAGMA user_version = ${version}`, params: [] }]);
  }
}

async function readMeta(sql: Sql, key: string): Promise<string | undefined> {
  const [row] = await sql.select("SELECT value FROM meta WHERE key = ?", [key]);
  const value = row?.["value"];
  return typeof value === "string" ? value : undefined;
}

export class LocalStore {
  // Documents are saved one at a time, in the order asked.
  private docWrites: Promise<void> = Promise.resolve();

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
    await migrate(sql, MIGRATIONS);
    // What it keeps about itself, read in one go: each read is a trip to
    // the database, and opening is on the way to the app's first draw.
    const meta = new Map<string, string>();
    for (const row of await sql.select("SELECT key, value FROM meta WHERE key IN ('device_id', 'log_read_under', 'clock')")) {
      const { key, value } = row;
      if (typeof key === "string" && typeof value === "string") meta.set(key, value);
    }
    const writes: Statement[] = [];
    let deviceId = meta.get("device_id");
    if (!deviceId) {
      deviceId = uuidv7();
      writes.push({ sql: "INSERT INTO meta (key, value) VALUES ('device_id', ?)", params: [deviceId] });
    }
    // A version that didn't know some fields or tables skipped changes to
    // them, though they still moved its place in the log. After an update
    // it reads the whole log again to pick them up: merging a change it
    // already has changes nothing.
    if (Number(meta.get("log_read_under") ?? 0) < SCHEMA_VERSION) {
      writes.push(
        { sql: "DELETE FROM meta WHERE key = 'last_seq'", params: [] },
        {
          sql: "INSERT INTO meta (key, value) VALUES ('log_read_under', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
          params: [String(SCHEMA_VERSION)],
        },
      );
    }
    if (writes.length > 0) await sql.batch(writes);
    const saved = meta.get("clock");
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

  /**
   * Merges a Yjs update (an edit, or a whole state) into a document's saved
   * state, and returns the result. Merging never loses words, and writes
   * go one at a time, so the editor saving and sync storing what came from
   * the server can't overwrite each other.
   */
  mergeDoc(docId: string, update: Uint8Array): Promise<Uint8Array> {
    const write = this.docWrites.then(async () => {
      const saved = await this.loadDoc(docId);
      const merged = saved ? Y.mergeUpdates([saved, update]) : update;
      await this.sql.batch([
        {
          sql: "INSERT INTO doc_state (doc_id, state) VALUES (?, ?) ON CONFLICT (doc_id) DO UPDATE SET state = excluded.state",
          params: [docId, toBase64(merged)],
        },
      ]);
      return merged;
    });
    this.docWrites = write.then(
      () => undefined,
      () => undefined,
    );
    return write;
  }

  /** Every project, note and task that isn't deleted: the documents a device keeps in step (their descriptions and words). */
  async documentIds(): Promise<string[]> {
    const rows = await this.sql.select(
      "SELECT id FROM note WHERE deleted_at IS NULL UNION ALL SELECT id FROM item WHERE deleted_at IS NULL UNION ALL SELECT id FROM project WHERE deleted_at IS NULL ORDER BY id",
    );
    return rows.map((row) => String(row["id"]));
  }

  /**
   * Deletes a row: it's hidden everywhere, and kept so it can be restored
   * from the Bin for 30 days. A project's items, and an item's subtasks, are hidden
   * with it without being deleted themselves, so they come back with it.
   */
  /** Deletes a project, task or note, to the Bin. A space's last project stays: it needs one. */
  async remove(table: "project" | "item" | "note", id: string): Promise<void> {
    if (table === "project" && (await this.projects()).every((p) => p.id === id)) throw new Error(LAST_PROJECT);
    await this.edit(table, id, { deleted_at: new Date(this.now()).toISOString() });
  }

  /**
   * Brings a deleted row back. A task or note in no project (from when
   * there was an Inbox) comes back in the space's first project, and a
   * step in its task's.
   */
  async restore(table: "project" | "item" | "note", id: string): Promise<void> {
    const [row] = table === "project" ? [] : await this.sql.select(`SELECT project_id, ${table === "item" ? "parent_item_id" : "NULL"} AS parent FROM ${table} WHERE id = ?`, [id]);
    const placed = z.object({ project_id: z.string().nullable(), parent: z.string().nullable() }).optional().parse(row);
    if (placed && placed.project_id === null) {
      const [parent] = placed.parent ? await this.sql.select("SELECT project_id FROM item WHERE id = ?", [placed.parent]) : [];
      const projectId = z.object({ project_id: z.string().nullable() }).optional().parse(parent)?.project_id ?? (await this.projects())[0]?.id ?? null;
      await this.edit(table, id, { deleted_at: null, project_id: projectId });
      return;
    }
    await this.edit(table, id, { deleted_at: null });
  }

  /**
   * Every task and note belongs to a project: any in none (the Inbox, from
   * before, or an older version's) goes to the Bin. How many went.
   */
  async binUnplaced(): Promise<number> {
    const rows = await this.sql.select(
      `SELECT 'item' AS kind, id FROM item WHERE project_id IS NULL AND deleted_at IS NULL
       UNION ALL SELECT 'note', id FROM note WHERE project_id IS NULL AND deleted_at IS NULL`,
    );
    const unplaced = z.array(z.object({ kind: z.enum(["item", "note"]), id: z.string() })).parse(rows);
    for (const { kind, id } of unplaced) await this.remove(kind, id);
    return unplaced.length;
  }

  /**
   * Makes sure the space has an area or project: if it has none, the one
   * given, with the id every device works out for it, so they all make the
   * same. Whether it made it.
   */
  async ensureProject(id: string, title: string, kind: ProjectKind = "project"): Promise<boolean> {
    if ((await this.projects()).length > 0) return false;
    const shape: Record<string, FieldValue> = kind === "area" ? { kind } : { kind, status: "planned" };
    await this.edit("project", id, { title, ...shape, sort_key: keyBetween(null, null), deleted_at: null });
    return true;
  }

  /** What's in the Trash, most recently deleted first. */
  async trash(): Promise<Trashed[]> {
    // Kept for 30 days, then gone for good.
    const since = new Date(this.now() - KEEP_DELETED_MS).toISOString();
    const rows = await this.sql.select(
      `SELECT * FROM (
       SELECT 'project' AS kind, id, title, deleted_at, NULL AS project_title, NULL AS parent_title, kind = 'area' AS is_area
         FROM project WHERE deleted_at IS NOT NULL
       UNION ALL
       SELECT 'item', item.id, item.title, item.deleted_at, project.title, parent.title, 0
         FROM item
         LEFT JOIN project ON project.id = item.project_id
         LEFT JOIN item AS parent ON parent.id = item.parent_item_id
         WHERE item.deleted_at IS NOT NULL AND project.deleted_at IS NULL AND parent.deleted_at IS NULL
       UNION ALL
       SELECT 'note', note.id, note.title, note.deleted_at, project.title, NULL, 0
         FROM note
         LEFT JOIN project ON project.id = note.project_id
         WHERE note.deleted_at IS NOT NULL AND project.deleted_at IS NULL
       ) WHERE deleted_at >= ? ORDER BY deleted_at DESC, id`,
      [since],
    );
    return rows.map((row) => Trashed.parse(row));
  }

  /** A project's notes (or the Inbox's, for null), in their order. A section's notes are those with its id. */
  async notes(projectId: string | null): Promise<Note[]> {
    const rows = await this.sql.select(`SELECT ${NOTE_COLUMNS} FROM note WHERE deleted_at IS NULL AND project_id IS ? ${BY_SORT_KEY}`, [projectId]);
    return rows.map((row) => Note.parse(row));
  }

  /** Every note that isn't deleted, wherever it is, leaving out those in deleted projects. */
  async allNotes(): Promise<Note[]> {
    const rows = await this.sql.select(
      `SELECT ${NOTE_COLUMNS.split(", ").map((c) => `note.${c}`).join(", ")} FROM note
       LEFT JOIN project ON project.id = note.project_id
       WHERE note.deleted_at IS NULL AND project.deleted_at IS NULL ORDER BY note.sort_key IS NULL, note.sort_key, note.id`,
    );
    return rows.map((row) => Note.parse(row));
  }

  /** Every project's sections, leaving out deleted ones and those in deleted projects. */
  async allSections(): Promise<NoteSection[]> {
    const rows = await this.sql.select(
      `SELECT note_section.id, note_section.project_id, note_section.name, note_section.sort_key FROM note_section
       JOIN project ON project.id = note_section.project_id AND project.deleted_at IS NULL
       WHERE note_section.deleted_at IS NULL ORDER BY note_section.sort_key IS NULL, note_section.sort_key, note_section.id`,
    );
    return rows.map((row) => NoteSection.parse(row));
  }

  async note(id: string): Promise<Note | undefined> {
    const [row] = await this.sql.select(`SELECT ${NOTE_COLUMNS} FROM note WHERE id = ? AND deleted_at IS NULL`, [id]);
    return row ? Note.parse(row) : undefined;
  }

  /** A project's sections, in their order. */
  async noteSections(projectId: string): Promise<NoteSection[]> {
    const rows = await this.sql.select(`SELECT id, project_id, name, sort_key FROM note_section WHERE deleted_at IS NULL AND project_id = ? ${BY_SORT_KEY}`, [projectId]);
    return rows.map((row) => NoteSection.parse(row));
  }

  /** A new note in a project (or the Inbox), first in Unsorted, where new notes land. */
  async addNote(projectId: string | null, fields: { title?: string; link_url?: string } = {}): Promise<string> {
    const unsorted = (await this.notes(projectId)).filter((n) => n.sectionId === null);
    const placement = placeAt(unsorted, 0);
    const id = await this.create("note", { ...fields, project_id: projectId, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("note", row.id, { sort_key: row.key });
    return id;
  }

  /**
   * Puts a note at `index` among the notes of a section in its project (or
   * among the unsorted ones, for null), as a card is dropped there.
   */
  async placeNote(noteId: string, sectionId: string | null, index: number): Promise<void> {
    const note = await this.note(noteId);
    if (!note) throw new Error("no such note");
    const there = (await this.notes(note.projectId)).filter((n) => n.sectionId === sectionId && n.id !== noteId);
    const placement = placeAt(there, index);
    await this.edit("note", noteId, { section_id: sectionId, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("note", row.id, { sort_key: row.key });
  }

  /** The start of each note's words, for its card; a note with none isn't in the map. */
  async notePreviews(noteIds: readonly string[]): Promise<Map<string, string>> {
    const previews = new Map<string, string>();
    if (noteIds.length === 0) return previews;
    const rows = await this.sql.select(`SELECT doc_id, state FROM doc_state WHERE doc_id IN (${noteIds.map(() => "?").join(", ")})`, [...noteIds]);
    for (const row of rows) {
      const state = row["state"];
      const preview = typeof state === "string" ? previewOf(fromBase64(state)) : "";
      if (preview) previews.set(String(row["doc_id"]), preview);
    }
    return previews;
  }

  /**
   * Moves a note to another project, or the Inbox, at the end of its notes
   * there, unsorted: sections belong to a project, so it leaves its own.
   */
  async moveNote(noteId: string, projectId: string | null): Promise<void> {
    const note = await this.note(noteId);
    if (!note) throw new Error("no such note");
    if (note.projectId === projectId) return;
    const there = await this.notes(projectId);
    const placement = placeAt(there, there.length);
    await this.edit("note", noteId, { project_id: projectId, section_id: null, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("note", row.id, { sort_key: row.key });
  }

  /** Links a note to a task; a link already there is left as it is. */
  async linkNote(noteId: string, itemId: string): Promise<void> {
    await this.link("note_item", { note_id: noteId, item_id: itemId });
  }

  /** Unlinks a note from a task, however many devices linked them. */
  async unlinkNote(noteId: string, itemId: string): Promise<void> {
    await this.unlink("note_item", { note_id: noteId, item_id: itemId });
  }

  /** A note's files, in their order. */
  async attachments(noteId: string): Promise<Attachment[]> {
    const rows = await this.sql.select(`SELECT ${ATTACHMENT_COLUMNS} FROM attachment WHERE note_id = ? AND deleted_at IS NULL ${BY_SORT_KEY}`, [noteId]);
    return rows.map((row) => Attachment.parse(row));
  }

  /** Attaches a file to a note, after its others. */
  async attach(noteId: string, file: NewAttachment): Promise<string> {
    if (!isFileHash(file.hash) || (file.previewHash !== undefined && !isFileHash(file.previewHash))) throw new Error("not a file's hash");
    if (!Number.isInteger(file.size) || file.size < 0 || file.size > MAX_FILE_BYTES) throw new Error("too big a file");
    const there = await this.attachments(noteId);
    const placement = placeAt(there, there.length);
    const id = await this.create("attachment", {
      note_id: noteId,
      file_hash: file.hash,
      name: file.name,
      mime: file.mime,
      size: file.size,
      preview_hash: file.previewHash ?? null,
      sort_key: placement.key,
    });
    for (const row of placement.rekey) await this.edit("attachment", row.id, { sort_key: row.key });
    return id;
  }

  /** Takes a file off its note. The note's other files, and the file elsewhere, stay. */
  async detach(attachmentId: string): Promise<void> {
    await this.edit("attachment", attachmentId, { deleted_at: new Date(this.now()).toISOString() });
  }

  /** Each note's first photo with a preview, by the preview's hash, for its card. */
  async notePictures(noteIds: readonly string[]): Promise<Map<string, string>> {
    const pictures = new Map<string, string>();
    if (noteIds.length === 0) return pictures;
    const rows = await this.sql.select(
      `SELECT note_id, preview_hash FROM attachment
       WHERE deleted_at IS NULL AND preview_hash IS NOT NULL AND note_id IN (${noteIds.map(() => "?").join(", ")})
       ${BY_SORT_KEY}`,
      [...noteIds],
    );
    for (const row of rows) {
      const noteId = row["note_id"];
      const preview = row["preview_hash"];
      if (typeof noteId === "string" && typeof preview === "string" && !pictures.has(noteId)) pictures.set(noteId, preview);
    }
    return pictures;
  }

  /** Every preview a device should keep: those of files on notes, and of projects' photos, that aren't deleted. */
  async previewHashes(): Promise<string[]> {
    const rows = await this.sql.select(
      `SELECT attachment.preview_hash FROM attachment
       JOIN note ON note.id = attachment.note_id AND note.deleted_at IS NULL
       WHERE attachment.deleted_at IS NULL AND attachment.preview_hash IS NOT NULL
       UNION
       SELECT image_preview_hash FROM project WHERE deleted_at IS NULL AND image_preview_hash IS NOT NULL
       ORDER BY 1`,
    );
    return rows.flatMap((row) => (typeof row["preview_hash"] === "string" ? [row["preview_hash"]] : []));
  }

  /** The comments on a task or note, oldest first. */
  async comments(ownerType: Commentable, ownerId: string): Promise<Comment[]> {
    const rows = await this.sql.select(
      "SELECT id, body, created_by, created_at, updated_at FROM comment WHERE owner_type = ? AND owner_id = ? AND deleted_at IS NULL ORDER BY created_hlc, id",
      [ownerType, ownerId],
    );
    return rows.map((row) => Comment.parse(row));
  }

  /** Which of these have comments from someone else that this device hasn't shown you yet. */
  async unseen(ownerType: Commentable, ownerIds: readonly string[]): Promise<Set<string>> {
    if (ownerIds.length === 0) return new Set();
    const rows = await this.sql.select(
      `SELECT DISTINCT comment.owner_id FROM comment
       LEFT JOIN seen ON seen.owner_type = comment.owner_type AND seen.owner_id = comment.owner_id
       WHERE comment.owner_type = ? AND comment.deleted_at IS NULL AND comment.created_by IS NOT ?
         AND (seen.hlc IS NULL OR comment.created_hlc > seen.hlc)
         AND comment.owner_id IN (${ownerIds.map(() => "?").join(", ")})`,
      [ownerType, this.userId, ...ownerIds],
    );
    return new Set(rows.map((row) => String(row["owner_id"])));
  }

  /** Marks a task's or note's comments, as they are now, seen on this device. */
  async markSeen(ownerType: Commentable, ownerId: string): Promise<void> {
    const [latest] = await this.sql.select("SELECT MAX(created_hlc) AS hlc FROM comment WHERE owner_type = ? AND owner_id = ?", [ownerType, ownerId]);
    const hlc = latest?.["hlc"];
    if (typeof hlc !== "string") return;
    await this.sql.batch([
      {
        sql: "INSERT INTO seen (owner_type, owner_id, hlc) VALUES (?, ?, ?) ON CONFLICT (owner_type, owner_id) DO UPDATE SET hlc = MAX(hlc, excluded.hlc)",
        params: [ownerType, ownerId, hlc],
      },
    ]);
  }

  /** Writes a comment on a task or note; refuses one with no words or too many. */
  async addComment(ownerType: Commentable, ownerId: string, body: string): Promise<string> {
    return this.create("comment", { owner_type: ownerType, owner_id: ownerId, body: commentText(body) });
  }

  /** Changes a comment's words. */
  async editComment(commentId: string, body: string): Promise<void> {
    await this.edit("comment", commentId, { body: commentText(body) });
  }

  /** Deletes a comment: it just goes, rather than to the Bin. */
  async deleteComment(commentId: string): Promise<void> {
    await this.edit("comment", commentId, { deleted_at: new Date(this.now()).toISOString() });
  }

  /** The reactions on each of these, by id, in the order of `REACTIONS`; one with none isn't in the map. */
  async reactions(ownerType: Reactable, ownerIds: readonly string[]): Promise<Map<string, Reactions>> {
    const found = new Map<string, Reactions>();
    if (ownerIds.length === 0) return found;
    const rows = await this.sql.select(
      `SELECT owner_id, emoji, created_by FROM reaction WHERE owner_type = ? AND deleted_at IS NULL AND owner_id IN (${ownerIds.map(() => "?").join(", ")})`,
      [ownerType, ...ownerIds],
    );
    for (const ownerId of ownerIds) {
      const mine = rows.filter((row) => row["owner_id"] === ownerId);
      const counted = REACTIONS.flatMap((emoji) => {
        const these = mine.filter((row) => row["emoji"] === emoji);
        // One each: two devices of one person reacting offline count once.
        const people = new Set(these.map((row) => String(row["created_by"])));
        return people.size === 0 ? [] : [{ emoji, count: people.size, mine: people.has(this.userId) }];
      });
      if (counted.length > 0) found.set(ownerId, counted);
    }
    return found;
  }

  /** Adds your reaction, or takes it back if it's there. */
  async react(ownerType: Reactable, ownerId: string, emoji: ReactionEmoji): Promise<void> {
    if (!REACTIONS.includes(emoji)) throw new Error("not one of the reactions");
    const yours = await this.sql.select(
      "SELECT id FROM reaction WHERE owner_type = ? AND owner_id = ? AND emoji = ? AND created_by = ? AND deleted_at IS NULL",
      [ownerType, ownerId, emoji, this.userId],
    );
    if (yours.length === 0) {
      await this.create("reaction", { owner_type: ownerType, owner_id: ownerId, emoji });
      return;
    }
    const now = new Date(this.now()).toISOString();
    for (const row of yours) await this.edit("reaction", String(row["id"]), { deleted_at: now });
  }

  /** Every pick from `since` on (YYYY-MM-DD), everyone's, oldest first. */
  async picks(since: string): Promise<TodayPick[]> {
    const rows = await this.sql.select("SELECT id, item_id, day, created_by FROM today_pick WHERE deleted_at IS NULL AND day >= ? ORDER BY id", [since]);
    return rows.map((row) => TodayPickRow.parse(row)).filter((pick): pick is TodayPick => pick.day !== null);
  }

  /**
   * Picks a task for your `day`, unless it's picked already; `claim` also
   * makes it yours if it's nobody's (in a shared space, picking one is
   * saying you'll do it).
   */
  async pick(itemId: string, day: string, claim: boolean): Promise<void> {
    const yours = await this.sql.select("SELECT id FROM today_pick WHERE item_id = ? AND day = ? AND created_by = ? AND deleted_at IS NULL", [itemId, day, this.userId]);
    if (yours.length === 0) await this.create("today_pick", { item_id: itemId, day });
    if (claim && (await this.item(itemId))?.assigneeId === null) await this.edit("item", itemId, { assignee_id: this.userId });
  }

  /** Takes a task off your `day`. */
  async unpick(itemId: string, day: string): Promise<void> {
    const yours = await this.sql.select("SELECT id FROM today_pick WHERE item_id = ? AND day = ? AND created_by = ? AND deleted_at IS NULL", [itemId, day, this.userId]);
    const now = new Date(this.now()).toISOString();
    for (const row of yours) await this.edit("today_pick", String(row["id"]), { deleted_at: now });
  }

  /** Queues a file kept on this device to send to the server. */
  async queueUpload(hash: string): Promise<void> {
    await this.sql.batch([{ sql: "INSERT INTO file_upload (hash, refused) VALUES (?, NULL) ON CONFLICT (hash) DO NOTHING", params: [hash] }]);
  }

  /** Files waiting to send, and why the server refused any it did. */
  async waitingUploads(): Promise<{ hash: string; refused: string | null }[]> {
    const rows = await this.sql.select("SELECT hash, refused FROM file_upload ORDER BY rowid");
    return rows.map((row) => ({ hash: String(row["hash"]), refused: typeof row["refused"] === "string" ? row["refused"] : null }));
  }

  /** The server has the file, or refused it for good (and says why). */
  async uploaded(hash: string, refused?: string): Promise<void> {
    await this.sql.batch([
      refused === undefined
        ? { sql: "DELETE FROM file_upload WHERE hash = ?", params: [hash] }
        : { sql: "UPDATE file_upload SET refused = ? WHERE hash = ?", params: [refused, hash] },
    ]);
  }

  /** Links a task to a whole section of notes, so it shows whatever is in it. */
  async linkSection(sectionId: string, itemId: string): Promise<void> {
    await this.link("section_item", { section_id: sectionId, item_id: itemId });
  }

  /** Unlinks a task from a section, however many devices linked them. */
  async unlinkSection(sectionId: string, itemId: string): Promise<void> {
    await this.unlink("section_item", { section_id: sectionId, item_id: itemId });
  }

  /** The sections a task is linked to, leaving out deleted ones, in their project's order. */
  async taskSections(itemId: string): Promise<NoteSection[]> {
    const rows = await this.sql.select(
      `SELECT DISTINCT note_section.id, note_section.project_id, note_section.name, note_section.sort_key FROM section_item
       JOIN note_section ON note_section.id = section_item.section_id AND note_section.deleted_at IS NULL
       WHERE section_item.item_id = ? AND section_item.deleted_at IS NULL ORDER BY note_section.sort_key, note_section.id`,
      [itemId],
    );
    return rows.map((row) => NoteSection.parse(row));
  }

  /** The tasks a whole section is linked to, leaving out deleted ones. */
  async sectionTasks(sectionId: string): Promise<Item[]> {
    const rows = await this.sql.select(
      `SELECT DISTINCT ${ITEM_COLUMNS.split(", ").map((c) => `item.${c}`).join(", ")} FROM section_item
       JOIN item ON item.id = section_item.item_id AND item.deleted_at IS NULL
       WHERE section_item.section_id = ? AND section_item.deleted_at IS NULL ORDER BY item.title, item.id`,
      [sectionId],
    );
    return rows.map((row) => Item.parse(row));
  }

  /** The tasks a note is linked to, leaving out deleted ones. */
  async noteTasks(noteId: string): Promise<Item[]> {
    const rows = await this.sql.select(
      `SELECT DISTINCT ${ITEM_COLUMNS.split(", ").map((c) => `item.${c}`).join(", ")} FROM note_item
       JOIN item ON item.id = note_item.item_id AND item.deleted_at IS NULL
       WHERE note_item.note_id = ? AND note_item.deleted_at IS NULL ORDER BY item.title, item.id`,
      [noteId],
    );
    return rows.map((row) => Item.parse(row));
  }

  /** The notes a task is linked to, leaving out deleted ones. */
  async taskNotes(itemId: string): Promise<Note[]> {
    const rows = await this.sql.select(
      `SELECT DISTINCT ${NOTE_COLUMNS.split(", ").map((c) => `note.${c}`).join(", ")} FROM note_item
       JOIN note ON note.id = note_item.note_id AND note.deleted_at IS NULL
       WHERE note_item.item_id = ? AND note_item.deleted_at IS NULL ORDER BY note.title, note.id`,
      [itemId],
    );
    return rows.map((row) => Note.parse(row));
  }

  /**
   * Makes a task from a note: in the note's project (or the Inbox), to do,
   * named after it, at the end of the project's tasks, and linked to it.
   */
  async makeTask(noteId: string): Promise<string> {
    const note = await this.note(noteId);
    if (!note) throw new Error("no such note");
    const there = await this.projectItems(note.projectId);
    const placement = placeAt(there, there.length);
    const itemId = await this.create("item", { title: note.title ?? note.linkTitle, status: "todo", project_id: note.projectId, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("item", row.id, { sort_key: row.key });
    await this.linkNote(noteId, itemId);
    return itemId;
  }

  /** A new section, last in its project. */
  async addSection(projectId: string, name: string): Promise<string> {
    const sections = await this.noteSections(projectId);
    const placement = placeAt(sections, sections.length);
    const id = await this.create("note_section", { project_id: projectId, name, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("note_section", row.id, { sort_key: row.key });
    return id;
  }

  /** Moves a section to `index` among its project's sections. */
  async placeSection(sectionId: string, index: number): Promise<void> {
    const [row] = await this.sql.select("SELECT project_id FROM note_section WHERE id = ? AND deleted_at IS NULL", [sectionId]);
    const projectId = row?.["project_id"];
    if (typeof projectId !== "string") throw new Error("no such section");
    const placement = moveTo(await this.noteSections(projectId), sectionId, index);
    await this.edit("note_section", sectionId, { sort_key: placement.key });
    for (const other of placement.rekey) await this.edit("note_section", other.id, { sort_key: other.key });
  }

  /** Deletes a section; its notes become unsorted, not deleted. */
  async removeSection(sectionId: string): Promise<void> {
    const rows = await this.sql.select("SELECT id FROM note WHERE section_id = ? AND deleted_at IS NULL", [sectionId]);
    for (const row of rows) await this.edit("note", String(row["id"]), { section_id: null });
    await this.edit("note_section", sectionId, { deleted_at: new Date(this.now()).toISOString() });
  }

  /** Every item that isn't deleted, in creation order. */
  async items(): Promise<Item[]> {
    const rows = await this.sql.select(`SELECT ${ITEM_COLUMNS} FROM item WHERE deleted_at IS NULL ORDER BY id`);
    return rows.map((row) => Item.parse(row));
  }

  /** A project's items, not its subtasks, in their order. Null is items in no project. */
  async projectItems(projectId: string | null): Promise<Item[]> {
    const rows = await this.sql.select(
      `SELECT ${ITEM_COLUMNS} FROM item WHERE deleted_at IS NULL AND parent_item_id IS NULL AND project_id IS ? ${BY_SORT_KEY}`,
      [projectId],
    );
    return rows.map((row) => Item.parse(row));
  }

  /**
   * A new task in a project (or the Inbox), last among its tasks with the
   * same status, as it's added at the end of that group of the list. A task
   * without a status counts as Someday.
   */
  async addTask(projectId: string | null, status: ItemStatus, fields: Readonly<Record<string, FieldValue>> = {}): Promise<string> {
    const group = (await this.projectItems(projectId)).filter((item) => (shownItemStatus(item.status) ?? "backlog") === status);
    const placement = placeAt(group, group.length);
    const id = await this.create("item", { ...fields, status, project_id: projectId, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("item", row.id, { sort_key: row.key });
    return id;
  }

  /** One item, unless it doesn't exist or is deleted. */
  async item(id: string): Promise<Item | undefined> {
    const [row] = await this.sql.select(`SELECT ${ITEM_COLUMNS} FROM item WHERE id = ? AND deleted_at IS NULL`, [id]);
    return row ? Item.parse(row) : undefined;
  }

  /** For each item with subtasks: how many there are, and how many are finished (done or cancelled). */
  async subtaskCounts(): Promise<Map<string, { done: number; total: number }>> {
    const rows = await this.sql.select(
      `SELECT parent_item_id AS parent, COUNT(*) AS total, SUM(status IN ('done', 'cancelled')) AS done
       FROM item WHERE deleted_at IS NULL AND parent_item_id IS NOT NULL GROUP BY parent_item_id`,
    );
    return new Map(rows.map((row) => [String(row["parent"]), { done: Number(row["done"] ?? 0), total: Number(row["total"]) }]));
  }

  /** An item's subtasks, in their order. */
  async subtasks(parentId: string): Promise<Item[]> {
    const rows = await this.sql.select(`SELECT ${ITEM_COLUMNS} FROM item WHERE deleted_at IS NULL AND parent_item_id = ? ${BY_SORT_KEY}`, [
      parentId,
    ]);
    return rows.map((row) => Item.parse(row));
  }

  /**
   * Adds a subtask to an item. There's one level only: a subtask can't
   * have subtasks.
   */
  async createSubtask(parentId: string, fields: Readonly<Record<string, FieldValue>>): Promise<string> {
    const [parent] = await this.sql.select("SELECT project_id, parent_item_id FROM item WHERE id = ? AND deleted_at IS NULL", [parentId]);
    if (!parent) throw new Error("no such item");
    if (parent["parent_item_id"] !== null) throw new Error("a subtask can't have subtasks");
    const projectId = parent["project_id"];
    return this.create("item", { ...fields, parent_item_id: parentId, project_id: typeof projectId === "string" ? projectId : null });
  }

  /**
   * Moves an item to another project, or to none, at the end of its list
   * there. Its subtasks go with it; a subtask only moves with its parent.
   */
  async moveToProject(itemId: string, projectId: string | null): Promise<void> {
    const item = await this.item(itemId);
    if (!item) throw new Error("no such item");
    if (item.parentItemId) throw new Error("a subtask moves with its parent");
    if (item.projectId === projectId) return;
    const there = await this.projectItems(projectId);
    const placement = placeAt(there, there.length);
    await this.edit("item", itemId, { project_id: projectId, sort_key: placement.key });
    for (const row of placement.rekey) await this.edit("item", row.id, { sort_key: row.key });
    for (const subtask of await this.subtasks(itemId)) await this.edit("item", subtask.id, { project_id: projectId });
  }

  async projects(): Promise<Project[]> {
    const rows = await this.sql.select(// Areas first, then projects, each in its own order.
      `SELECT id, title, status, sort_key, start_date, target_date, image_hash, image_preview_hash, kind FROM project WHERE deleted_at IS NULL ORDER BY kind IS NOT 'area', sort_key IS NULL, sort_key, id`);
    return rows.map((row) => Project.parse(row));
  }

  /** Gives a project a photo, by its hash and its preview's, or takes it away (null). */
  async setProjectPhoto(projectId: string, photo: { hash: string; previewHash: string | null } | null): Promise<void> {
    if (photo !== null && (!isFileHash(photo.hash) || (photo.previewHash !== null && !isFileHash(photo.previewHash)))) throw new Error("not a file's hash");
    await this.edit("project", projectId, { image_hash: photo?.hash ?? null, image_preview_hash: photo?.previewHash ?? null });
  }

  async labels(): Promise<Label[]> {
    const rows = await this.sql.select("SELECT id, name, color FROM label WHERE deleted_at IS NULL ORDER BY name, id");
    return rows.map((row) => Label.parse(row));
  }

  /** Which labels each item has, as item id → label ids. */
  async itemLabels(): Promise<Map<string, string[]>> {
    const rows = await this.sql.select(
      `SELECT DISTINCT item_label.item_id, item_label.label_id FROM item_label
       JOIN label ON label.id = item_label.label_id AND label.deleted_at IS NULL
       WHERE item_label.deleted_at IS NULL ORDER BY item_label.item_id, label.name`,
    );
    const byItem = new Map<string, string[]>();
    for (const row of rows) {
      const itemId = String(row["item_id"]);
      byItem.set(itemId, [...(byItem.get(itemId) ?? []), String(row["label_id"])]);
    }
    return byItem;
  }

  /** Gives an item a label, unless it has it already. */
  /**
   * Every dependency between things of one kind (items, by default), each
   * pair once, leaving out any to or from a deleted one (they come back if
   * it's restored).
   */
  async dependencies(kind: Linkable): Promise<Dependency[]> {
    const { links, rows } = LINKS[kind];
    const found = await this.sql.select(
      `SELECT DISTINCT d.blocker_id, d.blocked_id FROM ${links} d
       JOIN ${rows} blocker ON blocker.id = d.blocker_id AND blocker.deleted_at IS NULL
       JOIN ${rows} blocked ON blocked.id = d.blocked_id AND blocked.deleted_at IS NULL
       WHERE d.deleted_at IS NULL ORDER BY d.blocker_id, d.blocked_id`,
    );
    return found.map((row) => ({ blockerId: String(row["blocker_id"]), blockedId: String(row["blocked_id"]) }));
  }

  /** Every dependency between items. */
  async itemDependencies(): Promise<Dependency[]> {
    return this.dependencies("item");
  }

  /** Makes `blockedId` wait on `blockerId`. Refuses a link that would make a loop; a link already there is left as it is. */
  async addDependency(blockerId: string, blockedId: string, kind: Linkable = "item"): Promise<void> {
    const existing = await this.dependencies(kind);
    if (existing.some((d) => d.blockerId === blockerId && d.blockedId === blockedId)) return;
    if (wouldLoop(existing, blockerId, blockedId)) throw new Error("that would make them wait on each other");
    await this.create(LINKS[kind].links, { blocker_id: blockerId, blocked_id: blockedId });
  }

  /** Removes the link, however many devices made it. */
  async removeDependency(blockerId: string, blockedId: string, kind: Linkable = "item"): Promise<void> {
    await this.unlink(LINKS[kind].links, { blocker_id: blockerId, blocked_id: blockedId });
  }

  /** Every dependency between projects. */
  async projectDependencies(): Promise<Dependency[]> {
    const scheduled = new Set((await this.scheduledProjects()).map((project) => project.id));
    return (await this.dependencies("project")).filter((d) => scheduled.has(d.blockerId) && scheduled.has(d.blockedId));
  }

  /** Every project as the scheduling rules see it, by id. */
  async projectTasks(): Promise<Map<string, Task>> {
    return new Map((await this.scheduledProjects()).map((project) => [project.id, projectTaskOf(project)]));
  }

  /** The projects the timeline and scheduling see: not areas, whose dates and links are kept but unused. */
  async scheduledProjects(): Promise<Project[]> {
    return (await this.projects()).filter((project) => project.kind === "project");
  }

  /** Every item as the scheduling rules see it, by id. */
  async itemTasks(): Promise<Map<string, Task>> {
    return new Map((await this.items()).map((item) => [item.id, taskOf(item)]));
  }

  async addLabel(itemId: string, labelId: string): Promise<void> {
    await this.link("item_label", { item_id: itemId, label_id: labelId });
  }

  /** Takes a label off an item: every row linking them, in case two devices added it. */
  async removeLabel(itemId: string, labelId: string): Promise<void> {
    await this.unlink("item_label", { item_id: itemId, label_id: labelId });
  }

  /** Links two things through a link table, unless they're linked already. */
  private async link(table: LinkTable, ends: Record<string, string>): Promise<void> {
    const [where, values] = matching(ends);
    const existing = await this.sql.select(`SELECT 1 FROM ${table} WHERE ${where} AND deleted_at IS NULL`, values);
    if (existing.length === 0) await this.create(table, ends);
  }

  /** Unlinks two things: every row linking them, in case two devices linked them. */
  private async unlink(table: LinkTable, ends: Record<string, string>): Promise<void> {
    const [where, values] = matching(ends);
    const rows = await this.sql.select(`SELECT id FROM ${table} WHERE ${where} AND deleted_at IS NULL`, values);
    const now = new Date(this.now()).toISOString();
    for (const row of rows) await this.edit(table, String(row["id"]), { deleted_at: now });
  }
}

/** The tables that only link two other rows. */
type LinkTable = "item_label" | "item_dependency" | "project_dependency" | "note_item" | "section_item";

/** A WHERE clause matching every column given; the columns are the store's own names, never input. */
function matching(ends: Record<string, string>): [string, string[]] {
  const pairs = Object.entries(ends);
  return [pairs.map(([column]) => `${column} = ?`).join(" AND "), pairs.map(([, value]) => value)];
}

// A comment's words, trimmed; none, or too many, isn't a comment.
function commentText(body: string): string {
  const trimmed = body.trim();
  if (trimmed === "") throw new Error("a comment needs words");
  if (trimmed.length > MAX_COMMENT) throw new Error("too long a comment");
  return trimmed;
}
