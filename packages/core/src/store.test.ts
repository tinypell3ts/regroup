import { Database } from "bun:sqlite";
import * as Y from "yjs";
import { describe, expect, test } from "bun:test";
import { MAX_FIELD_TEXT, SCHEMA_VERSION, type Change } from "./change";
import { inLoops, isBlocked } from "./schedule";
import { firstProjectId } from "./spaces";
import { MAX_DRIFT_MS, compare, decode } from "./hlc";
import type { LoggedChange } from "./protocol";
import { LAST_PROJECT, LocalStore, MIGRATIONS, isFinished, shownItemStatus, shownProjectKind, shownProjectStatus, type ItemStatus, type Sql } from "./store";
import { bunSql } from "./test-sql";

const spaceId = "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f";

// The clock reading a change was stamped with.
function readingOf(change: Change | undefined) {
  const reading = change && decode(change.hlc);
  if (!reading) throw new Error("no change, or no readable clock");
  return reading;
}

// A clock that only moves when told to.
function clock(start = 1_764_460_800_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

async function device(userId = "user_a", time = clock(), sql = bunSql()) {
  return { store: await LocalStore.open(sql, { spaceId, userId, now: time.now }), time, sql };
}

// Delivers a device's outbox to another, as the server would, numbering each change.
let seq = 0;
async function deliver(from: LocalStore, to: LocalStore): Promise<Change[]> {
  const changes = await from.outbox();
  await to.applyRemote(changes.map((change): LoggedChange => ({ seq: ++seq, change })));
  await from.acknowledge(changes.map((c) => c.id), []);
  return changes;
}

describe("opening", () => {
  test("gives a new device an id, and keeps it and the clock when reopened", async () => {
    const db = new Database(":memory:");
    const time = clock();
    const first = await device("user_a", time, bunSql(db));
    await first.store.create("item", { title: "Paint hall" });
    const again = await device("user_a", time, bunSql(db));
    expect(again.store.deviceId).toBe(first.store.deviceId);
    const [change] = await again.store.outbox();
    const next = await again.store.edit("item", change?.rowId ?? "", { title: "Paint hall and stairs" });
    expect(compare(readingOf(next[0]), readingOf(change))).toBeGreaterThan(0);
  });

  test("opening an up-to-date store twice changes nothing", async () => {
    const db = new Database(":memory:");
    await device("user_a", clock(), bunSql(db));
    await device("user_a", clock(), bunSql(db));
    expect(db.query("PRAGMA user_version").get()).toEqual({ user_version: MIGRATIONS.length });
  });

  test("upgrades a store made by an older version, keeping its data", async () => {
    const db = new Database(":memory:");
    for (const statement of MIGRATIONS[0] ?? []) db.run(statement);
    db.run("PRAGMA user_version = 1");
    db.run("INSERT INTO item (id, title) VALUES ('0193f6c2-7a1e-7c3d-9f00-000000000001', 'Kept')");
    const { store } = await device("user_a", clock(), bunSql(db));
    expect(db.query("PRAGMA user_version").get()).toEqual({ user_version: MIGRATIONS.length });
    expect((await store.items()).map((i) => i.title)).toEqual(["Kept"]);
    expect(await store.loadDoc("notes")).toBeUndefined();
  });

  // An older version skipped changes to what it didn't know, so an
  // updated one reads the server's whole log again.
  test.each([
    ["by this version", String(SCHEMA_VERSION), 42],
    ["by an older version", String(SCHEMA_VERSION - 1), 0],
    ["before versions were recorded", undefined, 0],
  ])("keeps or restarts its place in the log when the log was read %s", async (_, readUnder, expected) => {
    const db = new Database(":memory:");
    const { store } = await device("user_a", clock(), bunSql(db));
    const [change] = await (await device("user_b")).store.edit("item", "0193f6c2-7a1e-7c3d-9f00-000000000001", { title: "x" });
    if (change) await store.applyRemote([{ seq: 42, change }]);
    if (readUnder === undefined) db.run("DELETE FROM meta WHERE key = 'log_read_under'");
    else db.run("UPDATE meta SET value = ? WHERE key = 'log_read_under'", [readUnder]);
    const again = await device("user_a", clock(), bunSql(db));
    expect(await again.store.lastSeq()).toBe(expected);
    expect((await again.store.items()).map((i) => i.title)).toEqual(["x"]);
  });

  test("a change an older version skipped is picked up once the log is read again", async () => {
    const db = new Database(":memory:");
    const other = await device("user_b");
    const [change] = await other.store.edit("project", "0193f6c2-7a1e-7c3d-9f00-000000000002", { title: "Life admin", kind: "area" });
    const [kind] = (await other.store.outbox()).filter((c) => c.field === "kind");
    const { store } = await device("user_a", clock(), bunSql(db));
    // What an older version did: kept the title, skipped the kind, moved on past both.
    if (change && kind) await store.applyRemote([{ seq: 1, change }, { seq: 2, change: { ...kind, field: "colour" } }]);
    db.run("UPDATE meta SET value = ? WHERE key = 'log_read_under'", [String(SCHEMA_VERSION - 1)]);
    const updated = (await device("user_a", clock(), bunSql(db))).store;
    expect(await updated.lastSeq()).toBe(0);
    if (change && kind) await updated.applyRemote([{ seq: 1, change }, { seq: 2, change: kind }]);
    expect((await updated.projects()).map((p) => [p.title, p.kind])).toEqual([["Life admin", "area"]]);
    expect(await updated.lastSeq()).toBe(2);
  });
});

describe("local edits", () => {
  test("a new item is in the list and in the outbox, one change per field", async () => {
    const { store } = await device();
    const id = await store.create("item", { title: "Get quotes", status: "todo" });
    expect(await store.items()).toMatchObject([{ id, title: "Get quotes", status: "todo" }]);
    const outbox = await store.outbox();
    expect(outbox.map((c) => [c.rowId, c.field, c.value])).toEqual([
      [id, "title", "Get quotes"],
      [id, "status", "todo"],
    ]);
  });

  test("an edit that fails part way leaves nothing behind", async () => {
    const sql = bunSql(new Database(":memory:"), (s) => s.sql.startsWith("INSERT INTO outbox"));
    const { store } = await device("user_a", clock(), sql);
    await expect(store.create("item", { title: "Get quotes" })).rejects.toThrow("disk full");
    expect(await store.items()).toEqual([]);
    expect(await sql.select("SELECT * FROM field_version")).toEqual([]);
  });

  test("refuses a field that doesn't sync", async () => {
    const { store } = await device();
    await expect(store.create("item", { colour: "red" })).rejects.toThrow("item.colour isn't a synced field");
  });

  test("a deleted item leaves the list", async () => {
    const { store } = await device();
    const id = await store.create("item", { title: "Get quotes" });
    await store.edit("item", id, { deleted_at: "2026-11-29T10:00:00.000Z" });
    expect(await store.items()).toEqual([]);
  });
});

describe("the outbox", () => {
  test("accepted changes leave it, refused ones stay but aren't sent again", async () => {
    const { store } = await device();
    await store.create("item", { title: "Get quotes", status: "todo" });
    const [title, status] = await store.outbox();
    await store.acknowledge([title?.id ?? ""], [{ id: status?.id ?? "", reason: "clock_ahead" }]);
    expect(await store.outbox()).toEqual([]);
  });
});

describe("changes from the server", () => {
  test("two devices editing different fields offline both keep both edits", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const id = await a.store.create("item", { title: "Get quotes", status: "todo" });
    await deliver(a.store, b.store);
    a.time.advance(1000);
    b.time.advance(2000);
    await a.store.edit("item", id, { title: "Get three quotes" });
    await b.store.edit("item", id, { status: "in_progress" });
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    const expected = [{ id, title: "Get three quotes", status: "in_progress" }];
    expect(await a.store.items()).toMatchObject(expected);
    expect(await b.store.items()).toMatchObject(expected);
  });

  test.each([
    ["the earlier edit is delivered first", false],
    ["the later edit is delivered first", true],
  ])("the same field edited on two devices offline, %s: the later edit wins on both", async (_, laterFirst) => {
    const a = await device("user_a");
    const b = await device("user_b");
    const id = await a.store.create("item", { title: "Get quotes" });
    await deliver(a.store, b.store);
    a.time.advance(1000);
    b.time.advance(5000);
    await a.store.edit("item", id, { title: "A's title" });
    await b.store.edit("item", id, { title: "B's title" });
    if (laterFirst) {
      await deliver(b.store, a.store);
      await deliver(a.store, b.store);
    } else {
      await deliver(a.store, b.store);
      await deliver(b.store, a.store);
    }
    expect((await a.store.items())[0]?.title).toBe("B's title");
    expect((await b.store.items())[0]?.title).toBe("B's title");
  });

  test("an edit made after receiving another wins, though this device's clock is behind", async () => {
    const a = await device("user_a", clock(1_764_460_800_000));
    const b = await device("user_b", clock(1_764_460_800_000 - 60_000));
    const id = await a.store.create("item", { title: "A's title" });
    await deliver(a.store, b.store);
    await b.store.edit("item", id, { title: "B's title" });
    await deliver(b.store, a.store);
    expect((await a.store.items())[0]?.title).toBe("B's title");
  });

  test("the same change arriving twice, or an old one arriving late, changes nothing", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const id = await a.store.create("item", { title: "Old" });
    const [old] = await deliver(a.store, b.store);
    a.time.advance(1000);
    await a.store.edit("item", id, { title: "New" });
    await deliver(a.store, b.store);
    if (old) await b.store.applyRemote([{ seq: ++seq, change: old }, { seq: ++seq, change: old }]);
    expect((await b.store.items())[0]?.title).toBe("New");
  });

  test("records how far through the server's log the device is", async () => {
    const { store } = await device();
    expect(await store.lastSeq()).toBe(0);
    const change = (await (await device("user_b")).store.edit("item", "0193f6c2-7a1e-7c3d-9f00-000000000001", { title: "x" }))[0];
    if (change) await store.applyRemote([{ seq: 41, change }, { seq: 42, change }]);
    expect(await store.lastSeq()).toBe(42);
    if (change) await store.applyRemote([{ seq: 7, change }]);
    expect(await store.lastSeq()).toBe(42);
  });

  test("skips a change to a field this version doesn't know, but still records its place in the log", async () => {
    const { store } = await device();
    const other = await device("user_b");
    const [change] = await other.store.edit("item", "0193f6c2-7a1e-7c3d-9f00-000000000001", { title: "x" });
    if (change) await store.applyRemote([{ seq: 9, change: { ...change, field: "colour", value: "red" } }]);
    expect(await store.items()).toEqual([]);
    expect(await store.lastSeq()).toBe(9);
  });

  test("a change from a device whose clock is ahead moves this device's clock past it", async () => {
    const a = await device("user_a", clock(1_764_460_800_000 + MAX_DRIFT_MS / 2));
    const b = await device("user_b", clock(1_764_460_800_000));
    const id = await a.store.create("item", { title: "From the future" });
    const [ahead] = await deliver(a.store, b.store);
    const [mine] = await b.store.edit("item", id, { title: "Mine" });
    expect(compare(readingOf(mine), readingOf(ahead))).toBeGreaterThan(0);
  });
});

describe("documents", () => {
  const textOf = (state: Uint8Array | undefined) => {
    const doc = new Y.Doc();
    if (state) Y.applyUpdate(doc, state);
    return doc.getText("body").toString();
  };

  test("edits are merged into what's saved, however many are saved at once", async () => {
    const { store } = await device();
    expect(await store.loadDoc("notes")).toBeUndefined();
    const doc = new Y.Doc();
    const edits: Uint8Array[] = [];
    doc.on("update", (update: Uint8Array) => edits.push(update));
    for (const word of ["Book ", "the ", "barn"]) doc.getText("body").insert(doc.getText("body").length, word);
    await Promise.all(edits.map((edit) => store.mergeDoc("notes", edit)));
    expect(textOf(await store.loadDoc("notes"))).toBe("Book the barn");
    expect(await store.loadDoc("other")).toBeUndefined();
  });

  test("merging in someone else's words keeps both", async () => {
    const { store } = await device();
    const mine = new Y.Doc();
    mine.getText("body").insert(0, "Mine. ");
    const theirs = new Y.Doc();
    theirs.getText("body").insert(0, "Theirs.");
    await store.mergeDoc("notes", Y.encodeStateAsUpdate(mine));
    const merged = textOf(await store.mergeDoc("notes", Y.encodeStateAsUpdate(theirs)));
    expect(merged).toContain("Mine. ");
    expect(merged).toContain("Theirs.");
  });

  test("every note and task that isn't deleted has a document to keep in step", async () => {
    const { store } = await device();
    const note = await store.create("note", { title: "Cake ideas" });
    const task = await store.create("item", { title: "Book the venue", status: "todo" });
    const gone = await store.create("note", { title: "Old" });
    await store.remove("note", gone);
    expect(await store.documentIds()).toEqual([note, task].sort());
  });
});

describe("when rows were made and changed", () => {
  const times = async (sql: Sql, id: string) =>
    (await sql.select("SELECT created_at, created_by, updated_at, updated_by FROM item WHERE id = ?", [id]))[0];
  const iso = (offset: number) => new Date(1_764_460_800_000 + offset).toISOString();

  test("a new item was made and last changed by its maker, at the time of the edit", async () => {
    const { store, sql } = await device("user_a");
    const id = await store.create("item", { title: "Get quotes", status: "todo" });
    expect(await times(sql, id)).toEqual({ created_at: iso(0), created_by: "user_a", updated_at: iso(0), updated_by: "user_a" });
  });

  test("a later edit by someone else moves only the updated columns", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const id = await a.store.create("item", { title: "Get quotes" });
    await deliver(a.store, b.store);
    b.time.advance(60_000);
    await b.store.edit("item", id, { status: "done" });
    await deliver(b.store, a.store);
    for (const { sql } of [a, b]) {
      expect(await times(sql, id)).toEqual({ created_at: iso(0), created_by: "user_a", updated_at: iso(60_000), updated_by: "user_b" });
    }
  });

  test("changes arriving out of order give the same answer", async () => {
    const a = await device("user_a");
    const id = await a.store.create("item", { title: "First" });
    a.time.advance(5000);
    await a.store.edit("item", id, { title: "Second" });
    const changes = await a.store.outbox();
    const b = await device("user_b");
    await b.store.applyRemote([...changes].reverse().map((change, i) => ({ seq: i + 1, change })));
    expect(await times(b.sql, id)).toEqual(await times(a.sql, id));
    expect(await times(b.sql, id)).toEqual({ created_at: iso(0), created_by: "user_a", updated_at: iso(5000), updated_by: "user_a" });
    expect((await b.store.items())[0]?.title).toBe("Second");
  });

  test("a change that loses its field still counts as an edit at its time", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const id = await a.store.create("item", { title: "Get quotes" });
    await deliver(a.store, b.store);
    b.time.advance(1000);
    await b.store.edit("item", id, { title: "B's, earlier" });
    a.time.advance(2000);
    await a.store.edit("item", id, { title: "A's, later" });
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    expect((await a.store.items())[0]?.title).toBe("A's, later");
    expect(await times(a.sql, id)).toEqual({ created_at: iso(0), created_by: "user_a", updated_at: iso(2000), updated_by: "user_a" });
  });

  test("an item from before these columns existed fills them in at its next change", async () => {
    const db = new Database(":memory:");
    for (const migration of MIGRATIONS.slice(0, 2)) for (const statement of migration) db.run(statement);
    db.run("PRAGMA user_version = 2");
    db.run("INSERT INTO item (id, title) VALUES ('0193f6c2-7a1e-7c3d-9f00-000000000001', 'From the spike')");
    const { store, sql } = await device("user_a", clock(), bunSql(db));
    expect(await times(sql, "0193f6c2-7a1e-7c3d-9f00-000000000001")).toEqual({ created_at: null, created_by: null, updated_at: null, updated_by: null });
    await store.edit("item", "0193f6c2-7a1e-7c3d-9f00-000000000001", { status: "todo" });
    expect(await times(sql, "0193f6c2-7a1e-7c3d-9f00-000000000001")).toEqual({ created_at: iso(0), created_by: "user_a", updated_at: iso(0), updated_by: "user_a" });
    expect((await store.items())[0]?.title).toBe("From the spike");
  });
});

describe("projects, items and labels", () => {
  test("upgrading the spike's store keeps its items, in no project", async () => {
    const db = new Database(":memory:");
    for (const migration of MIGRATIONS.slice(0, 3)) for (const statement of migration) db.run(statement);
    db.run("PRAGMA user_version = 3");
    db.run("INSERT INTO item (id, title, status) VALUES ('0193f6c2-7a1e-7c3d-9f00-000000000001', 'From the spike', 'todo')");
    const { store } = await device("user_a", clock(), bunSql(db));
    expect(await store.projectItems(null)).toMatchObject([{ title: "From the spike", status: "todo", projectId: null, sortKey: null }]);
    expect(await store.projects()).toEqual([]);
    expect(await store.labels()).toEqual([]);
  });

  test("projects are listed in their order, without deleted ones", async () => {
    const { store } = await device();
    await store.create("project", { title: "Kitchen", status: "planned", sort_key: "k" });
    await store.create("project", { title: "Wedding", status: "in_progress", sort_key: "V" });
    const gone = await store.create("project", { title: "Old", sort_key: "a" });
    await store.edit("project", gone, { deleted_at: "2026-11-29T10:00:00.000Z" });
    expect((await store.projects()).map((p) => [p.title, p.status])).toEqual([
      ["Wedding", "in_progress"],
      ["Kitchen", "planned"],
    ]);
  });

  test("a project's items are its top-level items in their order, with their fields", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Kitchen" });
    await store.create("item", { title: "Second", project_id: project, sort_key: "k", priority: 2 });
    const first = await store.create("item", { title: "First", project_id: project, sort_key: "V" });
    await store.create("item", { title: "Elsewhere", sort_key: "a" });
    await store.createSubtask(first, { title: "A subtask" });
    expect((await store.projectItems(project)).map((i) => [i.title, i.priority])).toEqual([
      ["First", null],
      ["Second", 2],
    ]);
    expect((await store.projectItems(null)).map((i) => i.title)).toEqual(["Elsewhere"]);
    expect(await store.subtasks(first)).toMatchObject([{ title: "A subtask", parentItemId: first, projectId: project }]);
  });

  test("reads one item, and counts each item's subtasks and how many are finished", async () => {
    const { store } = await device();
    const item = await store.create("item", { title: "Get quotes", status: "todo" });
    await store.createSubtask(item, { title: "Call builder A", status: "done" });
    await store.createSubtask(item, { title: "Call builder B", status: "cancelled" });
    const open = await store.createSubtask(item, { title: "Call builder C", status: "todo" });
    const gone = await store.createSubtask(item, { title: "Deleted", status: "done" });
    await store.edit("item", gone, { deleted_at: "2026-11-29T10:00:00.000Z" });
    expect(await store.item(item)).toMatchObject({ title: "Get quotes", status: "todo", parentItemId: null });
    expect(await store.item(open)).toMatchObject({ parentItemId: item });
    expect(await store.item(gone)).toBeUndefined();
    expect(await store.subtaskCounts()).toEqual(new Map([[item, { done: 2, total: 3 }]]));
  });

  test("an item moved to another project goes to the end of its list there, with its subtasks", async () => {
    const { store } = await device();
    const kitchen = await store.create("project", { title: "Kitchen" });
    const garden = await store.create("project", { title: "Garden" });
    await store.create("item", { title: "Already there", project_id: garden, sort_key: "V" });
    const item = await store.create("item", { title: "Get quotes", project_id: kitchen, sort_key: "k" });
    const subtask = await store.createSubtask(item, { title: "Call builders" });
    await store.moveToProject(item, garden);
    expect(await store.projectItems(kitchen)).toEqual([]);
    expect((await store.projectItems(garden)).map((i) => i.title)).toEqual(["Already there", "Get quotes"]);
    expect(await store.item(subtask)).toMatchObject({ projectId: garden, parentItemId: item });
    await expect(store.moveToProject(subtask, kitchen)).rejects.toThrow("a subtask moves with its parent");
    await store.moveToProject(item, null);
    expect((await store.projectItems(null)).map((i) => i.title)).toEqual(["Get quotes"]);
  });

  test("a subtask can't have subtasks", async () => {
    const { store } = await device();
    const item = await store.create("item", { title: "Get quotes" });
    const subtask = await store.createSubtask(item, { title: "Call builders" });
    await expect(store.createSubtask(subtask, { title: "Too deep" })).rejects.toThrow("a subtask can't have subtasks");
    await expect(store.createSubtask("0193f6c2-7a1e-7c3d-9f00-00000000dead", { title: "Orphan" })).rejects.toThrow("no such item");
  });

  test("two devices adding different labels to an item offline both keep both", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const item = await a.store.create("item", { title: "Paint hall" });
    const urgent = await a.store.create("label", { name: "Urgent", color: "#eb5757" });
    const garden = await a.store.create("label", { name: "Garden", color: "#27a644" });
    await deliver(a.store, b.store);
    await a.store.addLabel(item, urgent);
    await b.store.addLabel(item, garden);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    for (const { store } of [a, b]) expect((await store.itemLabels()).get(item)).toEqual([garden, urgent]);
  });

  test("the same label added on two devices offline shows once, and removing it removes it everywhere", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const item = await a.store.create("item", { title: "Paint hall" });
    const urgent = await a.store.create("label", { name: "Urgent", color: "#eb5757" });
    await deliver(a.store, b.store);
    await a.store.addLabel(item, urgent);
    await b.store.addLabel(item, urgent);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    expect((await a.store.itemLabels()).get(item)).toEqual([urgent]);
    await a.store.removeLabel(item, urgent);
    await deliver(a.store, b.store);
    for (const { store } of [a, b]) expect((await store.itemLabels()).get(item)).toBeUndefined();
  });

  test("adding a label an item already has adds nothing, and a deleted label disappears from items", async () => {
    const { store } = await device();
    const item = await store.create("item", { title: "Paint hall" });
    const urgent = await store.create("label", { name: "Urgent", color: "#eb5757" });
    await store.addLabel(item, urgent);
    const before = (await store.outbox()).length;
    await store.addLabel(item, urgent);
    expect((await store.outbox()).length).toBe(before);
    await store.edit("label", urgent, { deleted_at: "2026-11-29T10:00:00.000Z" });
    expect((await store.itemLabels()).get(item)).toBeUndefined();
    expect(await store.labels()).toEqual([]);
  });
});

describe("deleting and the Trash", () => {
  test("a deleted project hides its items with it, and restoring it brings them back as they were", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Kitchen", sort_key: "a" });
    // A space keeps a project of its own, so deleting another is allowed.
    await store.create("project", { title: "Garden", sort_key: "b" });
    const item = await store.create("item", { title: "Get quotes", project_id: project });
    await store.remove("project", project);
    expect((await store.projects()).map((p) => p.title)).toEqual(["Garden"]);
    expect((await store.trash()).map((t) => [t.kind, t.title])).toEqual([["project", "Kitchen"]]);
    await store.restore("project", project);
    expect((await store.projects()).map((p) => p.title)).toEqual(["Kitchen", "Garden"]);
    expect((await store.projectItems(project)).map((i) => i.id)).toEqual([item]);
    expect(await store.trash()).toEqual([]);
  });

  test("a deleted item is listed with its project, and restored", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Kitchen" });
    const item = await store.create("item", { title: "Get quotes", project_id: project });
    await store.remove("item", item);
    expect(await store.projectItems(project)).toEqual([]);
    expect(await store.trash()).toMatchObject([{ kind: "item", id: item, title: "Get quotes", projectTitle: "Kitchen", parentTitle: null }]);
    await store.restore("item", item);
    expect((await store.projectItems(project)).map((i) => i.title)).toEqual(["Get quotes"]);
  });

  test("a deleted item's subtasks go with it rather than being listed apart", async () => {
    const { store } = await device();
    const item = await store.create("item", { title: "Get quotes" });
    const subtask = await store.createSubtask(item, { title: "Call builders" });
    await store.remove("item", subtask);
    expect(await store.trash()).toMatchObject([{ id: subtask, parentTitle: "Get quotes" }]);
    await store.remove("item", item);
    expect((await store.trash()).map((t) => t.id)).toEqual([item]);
  });

  test("an item deleted before its project shows once the project is restored, still deleted", async () => {
    const { store, time } = await device();
    const project = await store.create("project", { title: "Kitchen" });
    // A space keeps a project of its own, so deleting another is allowed.
    await store.create("project", { title: "Garden" });
    const item = await store.create("item", { title: "Get quotes", project_id: project });
    await store.remove("item", item);
    time.advance(1000);
    await store.remove("project", project);
    expect((await store.trash()).map((t) => t.kind)).toEqual(["project"]);
    await store.restore("project", project);
    expect(await store.projectItems(project)).toEqual([]);
    expect((await store.trash()).map((t) => t.id)).toEqual([item]);
  });

  test("lists the most recently deleted first", async () => {
    const { store, time } = await device();
    const first = await store.create("item", { title: "First" });
    const second = await store.create("item", { title: "Second" });
    await store.remove("item", first);
    time.advance(1000);
    await store.remove("item", second);
    expect((await store.trash()).map((t) => t.title)).toEqual(["Second", "First"]);
  });

  test("deleting on one device hides it on the other, and restoring brings it back there", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const project = await a.store.create("project", { title: "Kitchen" });
    await a.store.create("project", { title: "Garden" });
    await deliver(a.store, b.store);
    await a.store.remove("project", project);
    await deliver(a.store, b.store);
    expect((await b.store.projects()).map((p) => p.title)).toEqual(["Garden"]);
    a.time.advance(1000);
    await a.store.restore("project", project);
    await deliver(a.store, b.store);
    expect((await b.store.projects()).map((p) => p.title).sort()).toEqual(["Garden", "Kitchen"]);
  });
});

describe("size limits", () => {
  test("a value longer than a field can hold is refused before anything is saved", async () => {
    const { store } = await device();
    const id = await store.create("item", { title: "Paint hall" });
    await expect(store.edit("item", id, { title: "x".repeat(MAX_FIELD_TEXT + 1) })).rejects.toThrow();
    expect((await store.item(id))?.title).toBe("Paint hall");
    expect((await store.outbox()).length).toBe(1);
  });
});

describe("dates", () => {
  test("an item's dates and milestone, and a project's dates, are kept and sync", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const project = await a.store.create("project", { title: "Move house", start_date: "2027-03-01", target_date: "2027-04-30" });
    const item = await a.store.create("item", { title: "Exchange contracts", project_id: project, due_date: "2027-03-20", is_milestone: true });
    const other = await a.store.create("item", { title: "Pack", project_id: project, start_date: "2027-03-10", due_date: "2027-03-25" });
    await deliver(a.store, b.store);
    for (const store of [a.store, b.store]) {
      expect(await store.item(item)).toMatchObject({ dueDate: "2027-03-20", startDate: null, isMilestone: true });
      expect(await store.item(other)).toMatchObject({ startDate: "2027-03-10", dueDate: "2027-03-25", isMilestone: false });
      expect((await store.projects())[0]).toMatchObject({ startDate: "2027-03-01", targetDate: "2027-04-30" });
    }
  });

  test("clearing a date syncs as no date", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const item = await a.store.create("item", { title: "Pack", due_date: "2027-03-25" });
    await deliver(a.store, b.store);
    await a.store.edit("item", item, { due_date: null, is_milestone: false });
    await deliver(a.store, b.store);
    expect(await b.store.item(item)).toMatchObject({ dueDate: null, isMilestone: false });
  });

  test("a stored value that isn't a real day reads as no date", async () => {
    const { store } = await device();
    const item = await store.create("item", { title: "Pack", due_date: "2027-02-30" });
    expect((await store.item(item))?.dueDate).toBeNull();
  });
});

describe("isFinished", () => {
  test.each([
    ["done", true],
    ["cancelled", true],
    ["todo", false],
    ["in_progress", false],
    ["backlog", false],
    [null, false],
  ])("%p → %p", (status, expected) => expect(isFinished(status)).toBe(expected));
});

describe("dependencies", () => {
  async function three() {
    const a = await device("user_a");
    const ids = await Promise.all(["Get quotes", "Book van", "Pack"].map((title) => a.store.create("item", { title })));
    const [quotes = "", van = "", pack = ""] = ids;
    return { a, quotes, van, pack };
  }

  test("an item waits on another until it's finished", async () => {
    const { a, quotes, van } = await three();
    await a.store.addDependency(quotes, van);
    expect(await a.store.itemDependencies()).toEqual([{ blockerId: quotes, blockedId: van }]);
    expect(isBlocked(van, await a.store.itemTasks(), await a.store.itemDependencies())).toBe(true);
    await a.store.edit("item", quotes, { status: "done" });
    expect(isBlocked(van, await a.store.itemTasks(), await a.store.itemDependencies())).toBe(false);
  });

  test("adding the same link again changes nothing", async () => {
    const { a, quotes, van } = await three();
    await a.store.addDependency(quotes, van);
    const before = (await a.store.outbox()).length;
    await a.store.addDependency(quotes, van);
    expect((await a.store.outbox()).length).toBe(before);
  });

  test.each([
    ["on itself", (q: string) => [q, q] as const],
    ["the other way round", (q: string, v: string) => [v, q] as const],
  ])("a link that would make a loop is refused: %s", async (_, link) => {
    const { a, quotes, van } = await three();
    await a.store.addDependency(quotes, van);
    const [blocker, blocked] = link(quotes, van);
    await expect(a.store.addDependency(blocker, blocked)).rejects.toThrow();
    expect(await a.store.itemDependencies()).toEqual([{ blockerId: quotes, blockedId: van }]);
  });

  test("a longer loop is refused too", async () => {
    const { a, quotes, van, pack } = await three();
    await a.store.addDependency(quotes, van);
    await a.store.addDependency(van, pack);
    await expect(a.store.addDependency(pack, quotes)).rejects.toThrow();
  });

  test("removing a link removes it however many devices made it", async () => {
    const { a, quotes, van } = await three();
    const b = await device("user_b");
    await deliver(a.store, b.store);
    await a.store.addDependency(quotes, van);
    await b.store.addDependency(quotes, van);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    expect(await a.store.itemDependencies()).toEqual([{ blockerId: quotes, blockedId: van }]);
    await a.store.removeDependency(quotes, van);
    await deliver(a.store, b.store);
    expect(await a.store.itemDependencies()).toEqual([]);
    expect(await b.store.itemDependencies()).toEqual([]);
  });

  test("a link to a deleted item goes with it, and comes back when it's restored", async () => {
    const { a, quotes, van } = await three();
    await a.store.addDependency(quotes, van);
    await a.store.remove("item", quotes);
    expect(await a.store.itemDependencies()).toEqual([]);
    await a.store.restore("item", quotes);
    expect(await a.store.itemDependencies()).toEqual([{ blockerId: quotes, blockedId: van }]);
  });

  test("two devices each adding half of a loop offline: both have it, and it's found", async () => {
    const { a, quotes, van } = await three();
    const b = await device("user_b");
    await deliver(a.store, b.store);
    await a.store.addDependency(quotes, van);
    await b.store.addDependency(van, quotes);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    for (const store of [a.store, b.store]) {
      expect([...inLoops(await store.itemDependencies())].sort()).toEqual([quotes, van].sort());
    }
  });
});

describe("shown statuses", () => {
  test.each([
    ["backlog", "backlog"],
    ["todo", "todo"],
    ["in_progress", "in_progress"],
    ["done", "done"],
    ["cancelled", "done"],
    ["something newer", null],
    [null, null],
  ] as [string | null, string | null][])("an item's %p shows as %p", (stored, shown) => expect<string | null>(shownItemStatus(stored)).toBe(shown));

  test.each([
    ["planned", "planned"],
    ["in_progress", "in_progress"],
    ["paused", "paused"],
    ["completed", "completed"],
    ["cancelled", "completed"],
    ["something newer", null],
    [null, null],
  ] as [string | null, string | null][])("a project's %p shows as %p", (stored, shown) => expect<string | null>(shownProjectStatus(stored)).toBe(shown));
});

describe("dependencies between projects", () => {
  test("a project waits on another, the link syncs, and a loop is refused", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const house = await a.store.create("project", { title: "Sell the flat", start_date: "2027-03-01", target_date: "2027-05-31" });
    const move = await a.store.create("project", { title: "Move house", start_date: "2027-04-01", target_date: "2027-06-30" });
    await a.store.addDependency(house, move, "project");
    await expect(a.store.addDependency(move, house, "project")).rejects.toThrow();
    await deliver(a.store, b.store);
    expect(await b.store.projectDependencies()).toEqual([{ blockerId: house, blockedId: move }]);
    // Items and projects keep their links apart.
    expect(await b.store.itemDependencies()).toEqual([]);
    const tasks = await b.store.projectTasks();
    expect(tasks.get(move)).toMatchObject({ startDate: "2027-04-01", dueDate: "2027-06-30", finished: false });
    expect(isBlocked(move, tasks, await b.store.projectDependencies())).toBe(true);
  });

  test.each([
    ["planned", false],
    ["in_progress", false],
    ["paused", false],
    ["completed", true],
    ["cancelled", true],
  ])("a project that's %s is finished: %p", async (status, finished) => {
    const { store } = await device();
    const id = await store.create("project", { title: "Move house", status });
    expect((await store.projectTasks()).get(id)?.finished).toBe(finished);
  });

  test("removing a project's link, and deleting a project, take its links away", async () => {
    const { store } = await device();
    const [one = "", two = "", three = ""] = await Promise.all(["One", "Two", "Three"].map((title) => store.create("project", { title })));
    await store.addDependency(one, two, "project");
    await store.addDependency(two, three, "project");
    await store.removeDependency(one, two, "project");
    await store.remove("project", three);
    expect(await store.projectDependencies()).toEqual([]);
  });
});

describe("notes and sections", () => {
  test("a note in a project, with a link, syncs to another device", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const wedding = await a.store.create("project", { title: "Wedding" });
    const note = await a.store.create("note", {
      title: "The barn venue",
      project_id: wedding,
      link_url: "https://example.com/barn",
      link_title: "The Old Barn",
      link_image: "https://example.com/barn.jpg",
    });
    await deliver(a.store, b.store);
    expect(await b.store.notes(wedding)).toEqual([
      expect.objectContaining({ id: note, title: "The barn venue", projectId: wedding, sectionId: null, linkUrl: "https://example.com/barn", linkTitle: "The Old Barn" }),
    ]);
    expect(await b.store.notes(null)).toEqual([]);
  });

  test("a note without a project is in the Inbox", async () => {
    const { store } = await device();
    const note = await store.create("note", { title: "Look at this later" });
    expect((await store.notes(null)).map((n) => n.id)).toEqual([note]);
    expect((await store.allNotes()).map((n) => n.id)).toEqual([note]);
  });

  test("notes come in their order", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const second = await store.create("note", { title: "Cake", project_id: project, sort_key: "b" });
    const first = await store.create("note", { title: "Dress", project_id: project, sort_key: "a" });
    expect((await store.notes(project)).map((n) => n.id)).toEqual([first, second]);
  });

  test("a project's sections come in their order, and only its own", async () => {
    const { store } = await device();
    const wedding = await store.create("project", { title: "Wedding" });
    const farm = await store.create("project", { title: "The Farm" });
    const cake = await store.create("note_section", { project_id: wedding, name: "Cake", sort_key: "b" });
    const venue = await store.create("note_section", { project_id: wedding, name: "Venue", sort_key: "a" });
    await store.create("note_section", { project_id: farm, name: "Planning permission", sort_key: "a" });
    expect((await store.noteSections(wedding)).map((s) => [s.id, s.name])).toEqual([
      [venue, "Venue"],
      [cake, "Cake"],
    ]);
  });

  test("deleting a section leaves its notes, unsorted", async () => {
    const { store } = await device();
    const wedding = await store.create("project", { title: "Wedding" });
    const cake = await store.create("note_section", { project_id: wedding, name: "Cake" });
    const note = await store.create("note", { title: "Lemon and elderflower", project_id: wedding, section_id: cake });
    await store.removeSection(cake);
    expect(await store.noteSections(wedding)).toEqual([]);
    expect(await store.note(note)).toMatchObject({ sectionId: null, projectId: wedding });
  });

  test.each([
    ["to another project", true],
    ["to the Inbox", false],
  ])("moving a note %s takes it out of its section, to the end", async (_, toProject) => {
    const { store } = await device();
    const wedding = await store.create("project", { title: "Wedding" });
    const farm = await store.create("project", { title: "The Farm" });
    const target = toProject ? farm : null;
    const already = await store.create("note", { title: "Already there", project_id: target, sort_key: "m" });
    const cake = await store.create("note_section", { project_id: wedding, name: "Cake" });
    const note = await store.create("note", { title: "An old barn", project_id: wedding, section_id: cake });
    await store.moveNote(note, target);
    expect(await store.note(note)).toMatchObject({ projectId: target, sectionId: null });
    expect((await store.notes(target)).map((n) => n.id)).toEqual([already, note]);
  });

  test("a deleted note leaves its project's notes", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const note = await store.create("note", { title: "Cake", project_id: project });
    await store.edit("note", note, { deleted_at: "2026-11-30T12:00:00.000Z" });
    expect(await store.notes(project)).toEqual([]);
    expect(await store.note(note)).toBeUndefined();
  });
});

describe("notes and tasks", () => {
  async function weddingWith(device_: Awaited<ReturnType<typeof device>>) {
    const project = await device_.store.create("project", { title: "Wedding" });
    const note = await device_.store.create("note", { title: "The barn venue", project_id: project });
    const task = await device_.store.create("item", { title: "Book the venue", project_id: project, status: "todo", sort_key: "a" });
    return { project, note, task };
  }

  test("a note linked to a task: each shows the other, on both devices", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const { note, task } = await weddingWith(a);
    await a.store.linkNote(note, task);
    await a.store.linkNote(note, task);
    await deliver(a.store, b.store);
    for (const store of [a.store, b.store]) {
      expect((await store.noteTasks(note)).map((t) => t.id)).toEqual([task]);
      expect((await store.taskNotes(task)).map((n) => n.id)).toEqual([note]);
    }
  });

  test("unlinking removes the link however many devices made it", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const { note, task } = await weddingWith(a);
    await deliver(a.store, b.store);
    await a.store.linkNote(note, task);
    await b.store.linkNote(note, task);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    await a.store.unlinkNote(note, task);
    await deliver(a.store, b.store);
    expect(await b.store.noteTasks(note)).toEqual([]);
  });

  test("a deleted task drops out of a note's tasks, and a deleted note out of a task's notes", async () => {
    const { store } = await device();
    const { note, task } = await weddingWith({ store } as Awaited<ReturnType<typeof device>>);
    await store.linkNote(note, task);
    await store.remove("item", task);
    expect(await store.noteTasks(note)).toEqual([]);
    await store.restore("item", task);
    await store.remove("note", note);
    expect(await store.taskNotes(task)).toEqual([]);
  });

  test("making a task from a note puts it to do, at the end of the project, linked", async () => {
    const d = await device();
    const { project, note, task } = await weddingWith(d);
    const made = await d.store.makeTask(note);
    expect(await d.store.item(made)).toMatchObject({ title: "The barn venue", status: "todo", projectId: project });
    expect((await d.store.projectItems(project)).map((i) => i.id)).toEqual([task, made]);
    expect((await d.store.noteTasks(note)).map((t) => t.id)).toEqual([made]);
  });

  test("a note with only a link makes a task named after the link", async () => {
    const { store } = await device();
    const note = await store.create("note", { link_url: "https://example.com", link_title: "Lakeside Hall" });
    const made = await store.makeTask(note);
    expect(await store.item(made)).toMatchObject({ title: "Lakeside Hall", projectId: null });
  });

  test("a deleted note is in the Bin, with its project, until restored", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const note = await store.create("note", { title: "Cake ideas", project_id: project });
    await store.remove("note", note);
    expect(await store.trash()).toEqual([expect.objectContaining({ kind: "note", id: note, title: "Cake ideas", projectTitle: "Wedding" })]);
    await store.restore("note", note);
    expect(await store.trash()).toEqual([]);
    expect(await store.note(note)).toMatchObject({ title: "Cake ideas" });
  });

  test("a note inside a deleted project shows only as the project, in the Bin", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    // A space keeps a project of its own, so deleting another is allowed.
    await store.create("project", { title: "Garden" });
    const note = await store.create("note", { title: "Cake ideas", project_id: project });
    await store.remove("note", note);
    await store.remove("project", project);
    expect((await store.trash()).map((t) => t.kind)).toEqual(["project"]);
  });
});

describe("tasks and sections", () => {
  async function venues(store: LocalStore) {
    const project = await store.create("project", { title: "Wedding" });
    const section = await store.create("note_section", { project_id: project, name: "Venue", sort_key: "a" });
    const task = await store.create("item", { title: "Book the venue", project_id: project, status: "todo", sort_key: "a" });
    return { project, section, task };
  }

  test("a task linked to a section shows it on both devices, once however often it's linked", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const { section, task } = await venues(a.store);
    await deliver(a.store, b.store);
    await a.store.linkSection(section, task);
    await b.store.linkSection(section, task);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    for (const store of [a.store, b.store]) expect((await store.taskSections(task)).map((s) => s.name)).toEqual(["Venue"]);
    await b.store.unlinkSection(section, task);
    await deliver(b.store, a.store);
    expect(await a.store.taskSections(task)).toEqual([]);
  });

  test("a linked section's notes are whatever is in it now, including ones added later", async () => {
    const { store } = await device();
    const { project, section, task } = await venues(store);
    await store.linkSection(section, task);
    const barn = await store.create("note", { title: "The barn", project_id: project, section_id: section, sort_key: "a" });
    const [linked] = await store.taskSections(task);
    const inIt = (await store.notes(project)).filter((n) => n.sectionId === linked?.id);
    expect(inIt.map((n) => n.id)).toEqual([barn]);
  });

  test("a deleted section drops off the tasks it was linked to", async () => {
    const { store } = await device();
    const { section, task } = await venues(store);
    await store.linkSection(section, task);
    await store.removeSection(section);
    expect(await store.taskSections(task)).toEqual([]);
  });

  test("a task's sections come in their project's order", async () => {
    const { store } = await device();
    const { project, section, task } = await venues(store);
    const cake = await store.create("note_section", { project_id: project, name: "Cake", sort_key: "0" });
    await store.linkSection(section, task);
    await store.linkSection(cake, task);
    expect((await store.taskSections(task)).map((s) => s.name)).toEqual(["Cake", "Venue"]);
  });
});

describe("making and placing notes", () => {
  const titlesOf = async (store: LocalStore, projectId: string | null) => (await store.notes(projectId)).map((n) => n.title);

  test("a new note goes first among the unsorted ones", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    await store.addNote(project, { title: "Cake" });
    await store.addNote(project, { title: "Flowers" });
    expect(await titlesOf(store, project)).toEqual(["Flowers", "Cake"]);
    const inbox = await store.addNote(null);
    expect(await store.note(inbox)).toMatchObject({ projectId: null, sectionId: null, title: null });
  });

  const placements: [string, number, string[]][] = [
    ["to the start", 0, ["C", "A", "B"]],
    ["between", 1, ["A", "C", "B"]],
    ["to the end", 2, ["A", "B", "C"]],
  ];
  test.each(placements)("placing a note %s of the unsorted ones", async (_name, index, expected) => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const ids: Record<string, string> = {};
    for (const [title, key] of [["A", "a"], ["B", "b"], ["C", "c"]] as const) ids[title] = await store.create("note", { title, project_id: project, sort_key: key });
    await store.placeNote(ids["C"] ?? "", null, index);
    expect(await titlesOf(store, project)).toEqual(expected);
  });

  test("placing a note in a section moves it there", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const venue = await store.create("note_section", { project_id: project, name: "Venue", sort_key: "a" });
    const barn = await store.addNote(project, { title: "The barn" });
    await store.placeNote(barn, venue, 0);
    expect(await store.note(barn)).toMatchObject({ sectionId: venue });
  });

  test("a note's card shows the start of its words, and a note with none shows none", async () => {
    const { store } = await device();
    const withWords = await store.addNote(null, { title: "Cake" });
    const without = await store.addNote(null, { title: "Flowers" });
    const doc = new Y.Doc();
    const paragraph = new Y.XmlElement("paragraph");
    const text = new Y.XmlText();
    text.insert(0, "Lemon and elderflower");
    paragraph.insert(0, [text]);
    doc.getXmlFragment("body").insert(0, [paragraph]);
    await store.mergeDoc(withWords, Y.encodeStateAsUpdate(doc));
    const previews = await store.notePreviews([withWords, without]);
    expect([...previews]).toEqual([[withWords, "Lemon and elderflower"]]);
    expect(await store.notePreviews([])).toEqual(new Map());
  });
});

describe("every task and note in a project", () => {
  test("the last project in a space can't be deleted, and the others can", async () => {
    const { store } = await device();
    const kitchen = await store.create("project", { title: "Kitchen" });
    const garden = await store.create("project", { title: "Garden" });
    await store.remove("project", kitchen);
    await expect(store.remove("project", garden)).rejects.toThrow(LAST_PROJECT);
    expect((await store.projects()).map((p) => p.title)).toEqual(["Garden"]);
  });

  test("tasks, their steps and notes in no project go to the Bin, and those in one stay", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Garden" });
    const kept = await store.create("item", { title: "Dig", project_id: project });
    const keptNote = await store.create("note", { title: "Seeds", project_id: project });
    const loose = await store.create("item", { title: "Call mum" });
    await store.createSubtask(loose, { title: "Find number" });
    await store.create("note", { title: "Loose idea" });
    expect(await store.binUnplaced()).toBe(3);
    expect((await store.items()).map((i) => i.id)).toEqual([kept]);
    expect((await store.allNotes()).map((n) => n.id)).toEqual([keptNote]);
    expect(await store.binUnplaced()).toBe(0);
  });

  const restores: [string, "item" | "note"][] = [
    ["a task", "item"],
    ["a note", "note"],
  ];
  test.each(restores)("%s from no project comes back in the space's first project", async (_name, table) => {
    const { store } = await device();
    const first = await store.create("project", { title: "Kitchen", sort_key: "a" });
    await store.create("project", { title: "Garden", sort_key: "b" });
    const id = await store.create(table, { title: "Loose" });
    await store.binUnplaced();
    await store.restore(table, id);
    const back = table === "item" ? await store.item(id) : await store.note(id);
    expect(back?.projectId).toBe(first);
  });

  test("a step from no project comes back with its task's project", async () => {
    const { store } = await device();
    await store.create("project", { title: "Kitchen", sort_key: "a" });
    const garden = await store.create("project", { title: "Garden", sort_key: "b" });
    const task = await store.create("item", { title: "Dig", project_id: garden });
    const step = await store.create("item", { title: "Find spade", parent_item_id: task });
    await store.binUnplaced();
    await store.restore("item", step);
    expect((await store.item(step))?.projectId).toBe(garden);
  });

  test("a space with no project gets the one given, once, and the same on every device", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const id = await firstProjectId("01a22b7d-3293-73c7-b22d-fcfc427968d7");
    expect(await a.store.ensureProject(id, "First project")).toBe(true);
    expect(await a.store.ensureProject(id, "First project")).toBe(false);
    expect(await b.store.ensureProject(id, "First project")).toBe(true);
    await deliver(a.store, b.store);
    await deliver(b.store, a.store);
    for (const { store } of [a, b]) expect((await store.projects()).map((p) => [p.id, p.title])).toEqual([[id, "First project"]]);
  });

  test("a space that has a project gets no other", async () => {
    const { store } = await device();
    await store.create("project", { title: "Garden" });
    expect(await store.ensureProject(await firstProjectId("01a22b7d-3293-73c7-b22d-fcfc427968d7"), "First project")).toBe(false);
    expect((await store.projects()).map((p) => p.title)).toEqual(["Garden"]);
  });
});

describe("areas", () => {
  test.each([
    ["area", "area"],
    ["project", "project"],
    [null, "project"],
    ["something newer", "project"],
  ] as [string | null, string][])("a project's kind %p reads as %p", (stored, shown) => expect<string>(shownProjectKind(stored)).toBe(shown));

  test("areas list before projects, each in its own order", async () => {
    const { store } = await device();
    await store.create("project", { title: "Garden", sort_key: "a" });
    await store.create("project", { title: "Kids", kind: "area", sort_key: "c" });
    await store.create("project", { title: "Kitchen", sort_key: "b" });
    await store.create("project", { title: "Everyday", kind: "area", sort_key: "d" });
    expect((await store.projects()).map((p) => p.title)).toEqual(["Kids", "Everyday", "Garden", "Kitchen"]);
  });

  test("a project from before areas is a project", async () => {
    const { store } = await device();
    await store.create("project", { title: "Kitchen" });
    expect((await store.projects()).map((p) => p.kind)).toEqual(["project"]);
  });

  test("turning a project into an area and back keeps its status, dates and links, on every device", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const kitchen = await a.store.create("project", { title: "Kitchen", status: "in_progress", start_date: "2026-12-01", target_date: "2027-03-01", sort_key: "a" });
    const garden = await a.store.create("project", { title: "Garden", sort_key: "b" });
    await a.store.create("project_dependency", { blocker_id: garden, blocked_id: kitchen });
    await a.store.edit("project", kitchen, { kind: "area" });
    await deliver(a.store, b.store);
    expect((await b.store.projects()).find((p) => p.id === kitchen)?.kind).toBe("area");
    await b.store.edit("project", kitchen, { kind: "project" });
    await deliver(b.store, a.store);
    const back = (await a.store.projects()).find((p) => p.id === kitchen);
    expect([back?.kind, back?.status, back?.startDate, back?.targetDate]).toEqual(["project", "in_progress", "2026-12-01", "2027-03-01"]);
    expect(await a.store.dependencies("project")).toHaveLength(1);
  });

  test("the timeline and scheduling leave areas and their links out", async () => {
    const { store } = await device();
    const kitchen = await store.create("project", { title: "Kitchen", start_date: "2026-12-01", target_date: "2027-01-01", sort_key: "a" });
    const garden = await store.create("project", { title: "Garden", sort_key: "b" });
    const hall = await store.create("project", { title: "Hall", sort_key: "c" });
    await store.create("project_dependency", { blocker_id: kitchen, blocked_id: garden });
    await store.create("project_dependency", { blocker_id: garden, blocked_id: hall });
    await store.edit("project", kitchen, { kind: "area" });
    expect([...(await store.projectTasks()).keys()].sort()).toEqual([garden, hall].sort());
    expect(await store.projectDependencies()).toEqual([{ blockerId: garden, blockedId: hall }]);
    expect((await store.scheduledProjects()).map((p) => p.title)).toEqual(["Garden", "Hall"]);
  });

  test("a space can start with an area, which has no status", async () => {
    const { store } = await device();
    const id = await firstProjectId("01a22b7d-3293-73c7-b22d-fcfc427968d7");
    expect(await store.ensureProject(id, "Everyday", "area")).toBe(true);
    expect((await store.projects()).map((p) => [p.id, p.title, p.kind, p.status])).toEqual([[id, "Everyday", "area", null]]);
  });

  test("the last-one rule counts areas and projects together", async () => {
    const { store } = await device();
    const everyday = await store.create("project", { title: "Everyday", kind: "area" });
    const garden = await store.create("project", { title: "Garden" });
    await store.remove("project", garden);
    await expect(store.remove("project", everyday)).rejects.toThrow(LAST_PROJECT);
  });

  test("the Bin says which deleted projects are areas", async () => {
    const { store } = await device();
    await store.create("project", { title: "Kitchen" });
    const kids = await store.create("project", { title: "Kids", kind: "area" });
    const garden = await store.create("project", { title: "Garden" });
    await store.remove("project", kids);
    await store.remove("project", garden);
    expect((await store.trash()).map((t) => [t.title, t.isArea]).sort()).toEqual([["Garden", false], ["Kids", true]]);
  });
});

describe("who's doing a task", () => {
  test("a task is nobody's to start with, and its person syncs", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const task = await a.store.create("item", { title: "Book the dentist" });
    expect((await a.store.item(task))?.assigneeId).toBeNull();
    await a.store.edit("item", task, { assignee_id: "user_b" });
    await deliver(a.store, b.store);
    expect((await b.store.item(task))?.assigneeId).toBe("user_b");
    await b.store.edit("item", task, { assignee_id: null });
    await deliver(b.store, a.store);
    expect((await a.store.item(task))?.assigneeId).toBeNull();
  });
});

describe("picking for today", () => {
  test("each person's picks are their own, everyone sees them, and picking twice is once", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const task = await a.store.create("item", { title: "Get a haircut" });
    await a.store.pick(task, "2026-12-03", false);
    await a.store.pick(task, "2026-12-03", false);
    await deliver(a.store, b.store);
    await b.store.pick(task, "2026-12-03", false);
    await deliver(b.store, a.store);
    // Two made in the same moment come in either order.
    expect((await a.store.picks("2026-12-01")).map((p) => [p.itemId, p.day, p.by]).sort()).toEqual([
      [task, "2026-12-03", "user_a"],
      [task, "2026-12-03", "user_b"],
    ]);
    await a.store.unpick(task, "2026-12-03");
    expect((await a.store.picks("2026-12-01")).map((p) => p.by)).toEqual(["user_b"]);
  });

  test("picking a task that's nobody's can make it yours, and never takes someone else's", async () => {
    const { store } = await device("user_a");
    const free = await store.create("item", { title: "Book the dentist" });
    const sams = await store.create("item", { title: "Sign the form", assignee_id: "user_b" });
    await store.pick(free, "2026-12-03", true);
    await store.pick(sams, "2026-12-03", true);
    expect((await store.item(free))?.assigneeId).toBe("user_a");
    expect((await store.item(sams))?.assigneeId).toBe("user_b");
  });

  test("only picks from the day given on are read", async () => {
    const { store } = await device();
    const task = await store.create("item", { title: "Milk" });
    await store.pick(task, "2026-11-01", false);
    await store.pick(task, "2026-12-03", false);
    expect((await store.picks("2026-12-01")).map((p) => p.day)).toEqual(["2026-12-03"]);
  });
});

describe("adding tasks", () => {
  // The list groups tasks by status, each group in its own order.
  const groupOf = async (store: LocalStore, projectId: string, status: ItemStatus) =>
    (await store.projectItems(projectId)).filter((i) => (shownItemStatus(i.status) ?? "backlog") === status).map((i) => i.title);

  const cases: [string, [string | null, string][], ItemStatus, string[]][] = [
    ["to an empty project", [], "todo", ["New"]],
    ["after the others with its status", [["todo", "A"], ["todo", "B"]], "todo", ["A", "B", "New"]],
    ["after its own status, whatever comes later", [["todo", "A"], ["done", "B"]], "todo", ["A", "New"]],
    ["after tasks without a status, as Someday", [[null, "A"], ["todo", "B"]], "backlog", ["A", "New"]],
  ];
  test.each(cases)("a new task goes %s", async (_name, existing, status, expected) => {
    const { store } = await device();
    const project = await store.create("project", { title: "Garden" });
    let key = "a";
    for (const [s, title] of existing) {
      await store.create("item", { title, status: s, project_id: project, sort_key: key });
      key = `${key}a`;
    }
    await store.addTask(project, status, { title: "New" });
    expect(await groupOf(store, project, status)).toEqual(expected);
  });

  test("a new task keeps the fields it's given, in the Inbox too", async () => {
    const { store } = await device();
    const id = await store.addTask(null, "todo", { title: "Buy seeds", due_date: "2026-12-01" });
    expect(await store.item(id)).toMatchObject({ projectId: null, status: "todo", title: "Buy seeds", dueDate: "2026-12-01" });
  });
});

describe("adding and ordering sections", () => {
  const namesOf = async (store: LocalStore, projectId: string) => (await store.noteSections(projectId)).map((s) => s.name);

  test("a new section goes last", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    await store.addSection(project, "Venue");
    await store.addSection(project, "Cake");
    expect(await namesOf(store, project)).toEqual(["Venue", "Cake"]);
  });

  const moves: [string, number, string[]][] = [
    ["first", 0, ["Cake", "Venue", "Dresses"]],
    ["second", 1, ["Venue", "Cake", "Dresses"]],
    ["last", 2, ["Venue", "Dresses", "Cake"]],
  ];
  test.each(moves)("moving a section to be %s", async (_name, index, expected) => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    await store.addSection(project, "Venue");
    await store.addSection(project, "Dresses");
    const cake = await store.addSection(project, "Cake");
    await store.placeSection(cake, index);
    expect(await namesOf(store, project)).toEqual(expected);
  });

  test("a deleted section's notes become unsorted, and the section can't be moved", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const venue = await store.addSection(project, "Venue");
    const barn = await store.addNote(project, { title: "The barn" });
    await store.placeNote(barn, venue, 0);
    await store.removeSection(venue);
    expect(await store.note(barn)).toMatchObject({ sectionId: null });
    expect(await namesOf(store, project)).toEqual([]);
    await expect(store.placeSection(venue, 0)).rejects.toThrow("no such section");
  });
});

describe("finding notes, sections and their tasks", () => {
  test("every note and section, but none in a deleted project", async () => {
    const { store } = await device();
    const wedding = await store.create("project", { title: "Wedding" });
    const farm = await store.create("project", { title: "The Farm" });
    await store.addNote(wedding, { title: "Cake" });
    await store.addNote(null, { title: "Inbox idea" });
    await store.addNote(farm, { title: "Grants" });
    await store.addSection(wedding, "Venue");
    await store.addSection(farm, "Planning");
    await store.remove("project", farm);
    expect((await store.allNotes()).map((n) => n.title).sort()).toEqual(["Cake", "Inbox idea"]);
    expect((await store.allSections()).map((s) => s.name)).toEqual(["Venue"]);
  });

  test("a section's tasks, leaving out deleted ones", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "Wedding" });
    const venue = await store.addSection(project, "Venue");
    const book = await store.create("item", { title: "Book the venue", status: "todo", project_id: project });
    const visit = await store.create("item", { title: "Visit the barn", status: "todo", project_id: project });
    await store.linkSection(venue, book);
    await store.linkSection(venue, visit);
    await store.remove("item", visit);
    expect((await store.sectionTasks(venue)).map((t) => t.title)).toEqual(["Book the venue"]);
  });
});

describe("files on notes", () => {
  const hash = (c: string) => c.repeat(64);
  const photo = { hash: hash("a"), name: "barn.jpg", mime: "image/jpeg", size: 2_000_000, previewHash: hash("b") };
  const contract = { hash: hash("c"), name: "contract.pdf", mime: "application/pdf", size: 300_000 };

  test("a note's files come in the order they were added, on both devices", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const note = await a.store.addNote(null, { title: "Venue" });
    await a.store.attach(note, photo);
    await a.store.attach(note, contract);
    await deliver(a.store, b.store);
    for (const store of [a.store, b.store]) {
      expect((await store.attachments(note)).map((f) => [f.name, f.fileHash, f.previewHash, f.size])).toEqual([
        ["barn.jpg", hash("a"), hash("b"), 2_000_000],
        ["contract.pdf", hash("c"), null, 300_000],
      ]);
    }
  });

  const refused: [string, typeof contract & { previewHash?: string }, string][] = [
    ["a name that isn't a hash", { ...contract, hash: "../../secret" }, "not a file's hash"],
    ["an upper-case hash", { ...contract, hash: "A".repeat(64) }, "not a file's hash"],
    ["a preview that isn't a hash", { ...contract, previewHash: "nope" }, "not a file's hash"],
    ["a file over 25 MB", { ...contract, size: 25 * 1024 * 1024 + 1 }, "too big a file"],
    ["a size that isn't whole", { ...contract, size: 1.5 }, "too big a file"],
  ];
  test.each(refused)("refuses %s", async (_name, file, message) => {
    const { store } = await device();
    const note = await store.addNote(null);
    await expect(store.attach(note, file)).rejects.toThrow(message);
    expect(await store.attachments(note)).toEqual([]);
  });

  test("taking a file off a note leaves its others, and the same file on another note", async () => {
    const { store } = await device();
    const venue = await store.addNote(null, { title: "Venue" });
    const lawyer = await store.addNote(null, { title: "Lawyer" });
    const onVenue = await store.attach(venue, contract);
    await store.attach(venue, photo);
    await store.attach(lawyer, contract);
    await store.detach(onVenue);
    expect((await store.attachments(venue)).map((f) => f.name)).toEqual(["barn.jpg"]);
    expect((await store.attachments(lawyer)).map((f) => f.name)).toEqual(["contract.pdf"]);
  });

  test("a deleted note's files come back with it from the Bin", async () => {
    const { store } = await device();
    const note = await store.addNote(null, { title: "Venue" });
    await store.attach(note, photo);
    await store.remove("note", note);
    await store.restore("note", note);
    expect((await store.attachments(note)).map((f) => f.name)).toEqual(["barn.jpg"]);
  });
});

test("a note's card picture is its first photo with a preview", async () => {
  const { store } = await device();
  const venue = await store.addNote(null, { title: "Venue" });
  const papers = await store.addNote(null, { title: "Papers" });
  const plain = await store.addNote(null, { title: "Plain" });
  await store.attach(venue, { hash: "c".repeat(64), name: "contract.pdf", mime: "application/pdf", size: 1 });
  const first = await store.attach(venue, { hash: "a".repeat(64), name: "barn.jpg", mime: "image/jpeg", size: 1, previewHash: "1".repeat(64) });
  await store.attach(venue, { hash: "b".repeat(64), name: "lake.jpg", mime: "image/jpeg", size: 1, previewHash: "2".repeat(64) });
  await store.attach(papers, { hash: "d".repeat(64), name: "letter.pdf", mime: "application/pdf", size: 1 });
  expect(await store.notePictures([venue, papers, plain])).toEqual(new Map([[venue, "1".repeat(64)]]));
  await store.detach(first);
  expect(await store.notePictures([venue])).toEqual(new Map([[venue, "2".repeat(64)]]));
  expect(await store.notePictures([])).toEqual(new Map());
});

describe("comments", () => {
  test("a comment on a task shows on both devices, oldest first, with who wrote it and when", async () => {
    const time = clock();
    const a = await device("user_a", time);
    const b = await device("user_b", time);
    const task = await a.store.create("item", { title: "Book the venue", status: "todo" });
    await a.store.addComment("item", task, "  Shall we book the barn?  ");
    await deliver(a.store, b.store);
    time.advance(60_000);
    await b.store.addComment("item", task, "Yes, the barn.");
    await deliver(b.store, a.store);
    for (const store of [a.store, b.store]) {
      const comments = await store.comments("item", task);
      expect(comments.map((c) => [c.body, c.writtenBy])).toEqual([
        ["Shall we book the barn?", "user_a"],
        ["Yes, the barn.", "user_b"],
      ]);
      expect(comments[0]?.writtenAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    }
  });

  test("a comment can be edited, saying when, and deleted", async () => {
    const time = clock();
    const { store } = await device("user_a", time);
    const note = await store.addNote(null, { title: "Venue" });
    const comment = await store.addComment("note", note, "Barn?");
    time.advance(60_000);
    await store.editComment(comment, "The barn, or the lake?");
    const [edited] = await store.comments("note", note);
    expect(edited?.body).toBe("The barn, or the lake?");
    expect(edited?.changedAt).not.toBe(edited?.writtenAt);
    await store.deleteComment(comment);
    expect(await store.comments("note", note)).toEqual([]);
    expect((await store.trash()).map((t) => t.kind)).toEqual([]);
  });

  test.each([
    ["no words", "   ", "a comment needs words"],
    ["too many words", "x".repeat(10_001), "too long a comment"],
  ])("refuses a comment with %s", async (_name, body, message) => {
    const { store } = await device();
    await expect(store.addComment("item", "any", body)).rejects.toThrow(message);
  });

  test("comments on a task in the Bin come back with it", async () => {
    const { store } = await device();
    const task = await store.create("item", { title: "Book the venue", status: "todo" });
    await store.addComment("item", task, "Barn?");
    await store.remove("item", task);
    await store.restore("item", task);
    expect((await store.comments("item", task)).map((c) => c.body)).toEqual(["Barn?"]);
  });
});

describe("reactions", () => {
  test("each person's reactions count once, show as theirs, and only theirs come off", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const note = await a.store.addNote(null, { title: "Venue" });
    await a.store.react("note", note, "👍");
    await a.store.react("note", note, "🎉");
    await deliver(a.store, b.store);
    await b.store.react("note", note, "👍");
    await deliver(b.store, a.store);
    expect((await a.store.reactions("note", [note])).get(note)).toEqual([
      { emoji: "👍", count: 2, mine: true },
      { emoji: "🎉", count: 1, mine: true },
    ]);
    await b.store.react("note", note, "👍");
    await deliver(b.store, a.store);
    expect((await a.store.reactions("note", [note])).get(note)).toEqual([
      { emoji: "👍", count: 1, mine: true },
      { emoji: "🎉", count: 1, mine: true },
    ]);
    expect((await b.store.reactions("note", [note])).get(note)?.[0]).toEqual({ emoji: "👍", count: 1, mine: false });
  });

  test("reactions on comments and tasks are kept apart, and only the six are allowed", async () => {
    const { store } = await device();
    const task = await store.create("item", { title: "Book the venue", status: "todo" });
    const comment = await store.addComment("item", task, "Barn?");
    await store.react("comment", comment, "❤️");
    expect([...(await store.reactions("comment", [comment, "other"]))]).toEqual([[comment, [{ emoji: "❤️", count: 1, mine: true }]]]);
    expect(await store.reactions("item", [task])).toEqual(new Map());
    await expect(store.react("item", task, "🍕" as "👍")).rejects.toThrow("not one of the reactions");
    expect(await store.reactions("item", [])).toEqual(new Map());
  });
});

describe("what's new", () => {
  test("others' comments are new until seen, yours never are, and each device keeps its own", async () => {
    const time = clock();
    const a = await device("user_a", time);
    const b = await device("user_b", time);
    const task = await a.store.create("item", { title: "Book the venue", status: "todo" });
    const quiet = await a.store.create("item", { title: "Pack the boxes", status: "todo" });
    await a.store.addComment("item", task, "Barn?");
    expect(await a.store.unseen("item", [task, quiet])).toEqual(new Set());
    await deliver(a.store, b.store);
    expect(await b.store.unseen("item", [task, quiet])).toEqual(new Set([task]));
    await b.store.markSeen("item", task);
    expect(await b.store.unseen("item", [task])).toEqual(new Set());
    time.advance(60_000);
    await a.store.addComment("item", task, "Or the lake?");
    await deliver(a.store, b.store);
    expect(await b.store.unseen("item", [task])).toEqual(new Set([task]));
    await b.store.addComment("item", task, "The barn.");
    expect(await b.store.unseen("item", [task])).toEqual(new Set([task]));
    await b.store.markSeen("item", task);
    expect(await b.store.unseen("item", [task])).toEqual(new Set());
    expect(await b.store.unseen("item", [])).toEqual(new Set());
  });

  test("a deleted comment isn't new", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const note = await a.store.addNote(null, { title: "Venue" });
    const comment = await a.store.addComment("note", note, "Barn?");
    await a.store.deleteComment(comment);
    await deliver(a.store, b.store);
    expect(await b.store.unseen("note", [note])).toEqual(new Set());
  });
});

test("the Bin keeps what's deleted for 30 days, then lets it go", async () => {
  const time = clock();
  const { store } = await device("user_a", time);
  const old = await store.create("item", { title: "Old", status: "todo" });
  await store.remove("item", old);
  time.advance(25 * 86_400_000);
  const recent = await store.create("item", { title: "Recent", status: "todo" });
  await store.remove("item", recent);
  expect((await store.trash()).map((t) => t.title)).toEqual(["Recent", "Old"]);
  time.advance(6 * 86_400_000);
  expect((await store.trash()).map((t) => t.title)).toEqual(["Recent"]);
});

describe("a project's photo", () => {
  test("a project's photo shows on both devices, its preview is kept, and it can be taken away", async () => {
    const a = await device("user_a");
    const b = await device("user_b");
    const project = await a.store.create("project", { title: "The Farm" });
    await a.store.setProjectPhoto(project, { hash: "a".repeat(64), previewHash: "b".repeat(64) });
    await deliver(a.store, b.store);
    expect((await b.store.projects()).find((p) => p.id === project)).toMatchObject({ imageHash: "a".repeat(64), imagePreviewHash: "b".repeat(64) });
    expect(await b.store.previewHashes()).toEqual(["b".repeat(64)]);
    await b.store.setProjectPhoto(project, null);
    await deliver(b.store, a.store);
    expect((await a.store.projects()).find((p) => p.id === project)).toMatchObject({ imageHash: null, imagePreviewHash: null });
  });

  test("refuses a photo that isn't named by a hash", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "The Farm" });
    await expect(store.setProjectPhoto(project, { hash: "../photo.jpg", previewHash: null })).rejects.toThrow("not a file's hash");
  });

  test("a project's description is a document kept in step, like a task's", async () => {
    const { store } = await device();
    const project = await store.create("project", { title: "The Farm" });
    // A space keeps a project of its own, so deleting another is allowed.
    await store.create("project", { title: "Garden" });
    expect(await store.documentIds()).toContain(project);
    await store.remove("project", project);
    expect(await store.documentIds()).not.toContain(project);
  });
});
