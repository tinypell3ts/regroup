import { Database } from "bun:sqlite";
import type { Sql, Statement } from "./store";

// Bun's SQLite behind the same interface the app's Tauri shell provides,
// for tests. `failOn` makes a statement fail, to check a batch is all or nothing.
export function bunSql(db = new Database(":memory:"), failOn?: (s: Statement) => boolean): Sql {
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
