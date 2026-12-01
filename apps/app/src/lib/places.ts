import { FIRST_AREA_NAME, firstProjectId, type SyncClient } from "@regroup/core";
import { openStore, storeChanged } from "./store";

// Every task and note is in an area or project, and every space has one.
// Once a space has caught up with the server (so its projects have all
// arrived), anything in neither goes to the Bin, and a space with none
// gets the area Everyday, the same one on every device.

/** Why Delete is greyed out on a space's last area or project. */
export const NEEDS_A_PROJECT = "A space needs at least one area or project.";

const tidying = new Set<string>();

export async function keepPlaced(spaceId: string, sync: SyncClient): Promise<void> {
  if (tidying.has(spaceId)) return;
  tidying.add(spaceId);
  try {
    const store = await openStore(spaceId);
    const binned = await store.binUnplaced();
    const made = await store.ensureProject(await firstProjectId(spaceId), FIRST_AREA_NAME, "area");
    if (binned === 0 && !made) return;
    storeChanged();
    sync.changed();
  } finally {
    tidying.delete(spaceId);
  }
}
