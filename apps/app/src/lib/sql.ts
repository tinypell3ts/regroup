import { invoke } from "@tauri-apps/api/core";
import type { Sql } from "@regroup/core";

// SQL on one of the device's databases, by name, run by the Tauri shell's
// SQLite (src-tauri/src/db.rs). Rows come back as plain objects; the store
// checks their shape with Zod.
export function tauriSql(name: string): Sql {
  return {
    batch: (statements) => invoke("db_batch", { name, statements }),
    select: (sql, params = []) => invoke("db_select", { name, sql, params }),
  };
}


/** Deletes every database on the device, closing them first. */
export function deleteAllDatabases(): Promise<void> {
  return invoke("db_delete_all");
}
