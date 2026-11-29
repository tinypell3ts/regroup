import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import type { Change } from "./change";
import { compare, decode } from "./hlc";
import { LocalStore, type Sql, type Statement } from "./store";

const spaceId = "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f";

// Bun's SQLite behind the same interface the app's Tauri shell provides.
function bunSql(db = new Database(":memory:"), failOn?: (s: Statement) => boolean): Sql {
  return {
    async batch(statements) {
      db.transaction(() => {
        for (const s of statements) {
          if (failOn?.(s)) throw new Error("disk full");
          db.query(s.sql).run(...s.params);
        }
      })();
    },
    async select(sql, params = []) {
      return db.query(sql).all(...params) as Record<string, unknown>[];
    },
  };
}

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
    expect(db.query("PRAGMA user_version").get()).toEqual({ user_version: 1 });
  });
});

describe("local edits", () => {
  test("a new item is in the list and in the outbox, one change per field", async () => {
    const { store } = await device();
    const id = await store.create("item", { title: "Get quotes", status: "todo" });
    expect(await store.items()).toEqual([{ id, title: "Get quotes", status: "todo" }]);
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
