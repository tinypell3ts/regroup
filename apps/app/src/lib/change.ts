import type { LocalStore, Placement, SyncedTable } from "@tiny-planner/core";
import { openStore, storeChanged } from "./store";
import { startSync } from "./sync";

/**
 * Makes a change to the local store, then tells every live query and the
 * sync client. Every edit in the UI goes through here.
 */
export async function change<T>(edit: (store: LocalStore) => Promise<T>): Promise<T> {
  const store = await openStore();
  try {
    return await edit(store);
  } finally {
    storeChanged();
    // Without sync (no token, say) edits still save locally.
    startSync()
      .then((sync) => sync.changed())
      .catch(() => undefined);
  }
}

/** Gives row `id` its placement's key, and any rows it moved aside theirs. */
export async function applyPlacement(store: LocalStore, table: SyncedTable, id: string, placement: Placement): Promise<void> {
  await store.edit(table, id, { sort_key: placement.key });
  for (const row of placement.rekey) await store.edit(table, row.id, { sort_key: row.key });
}
