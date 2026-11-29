import { invoke } from "@tauri-apps/api/core";
import type { Sql } from "@tiny-planner/core";

// The local store's SQL, run by the Tauri shell's SQLite (src-tauri/src/lib.rs).
// Rows come back as plain objects; the store checks their shape with Zod.
export const tauriSql: Sql = {
  batch: (statements) => invoke("db_batch", { statements }),
  select: (sql, params = []) => invoke("db_select", { sql, params }),
};
