import { LocalStore } from "@regroup/core";
import { coalesce } from "./coalesce";
import { tauriSql } from "./sql";
import { markStartup } from "./startup";

// The space the app shows, and who's editing it: set once the app knows
// who's signed in, before anything opens a store.
let current: { spaceId: string; userId: string } | undefined;
const opening = new Map<string, Promise<LocalStore>>();

export function openSpace(spaceId: string, userId: string): void {
  current = { spaceId, userId };
}

/** Who's signed in on this device, once known. */
export function currentUserId(): string | undefined {
  return current?.userId;
}

/** The space the app shows, once one is set. */
export function currentSpaceId(): string | undefined {
  return current?.spaceId;
}

// Each space's store is opened once, from the space's own database:
// opening runs migrations, which mustn't run twice at the same time
// (React's StrictMode mounts effects twice). Without a space, it's the
// one the app shows; the others are opened to sync in the background.
export function openStore(spaceId = current?.spaceId): Promise<LocalStore> {
  if (!current || !spaceId) return Promise.reject(new Error("no space is open yet"));
  let store = opening.get(spaceId);
  if (!store) {
    store = LocalStore.open(tauriSql(spaceId), { spaceId, userId: current.userId });
    if (spaceId === current.spaceId) void store.then(() => markStartup("database"), () => undefined);
    opening.set(spaceId, store);
  }
  return store;
}

const changeListeners = new Set<() => void>();

/** Calls `listener` whenever the store's data may have changed; returns a function that stops it. */
export function onStoreChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/**
 * Tells every live query to read the store again: at once, and then at
 * most every tenth of a second while changes keep coming.
 */
export const storeChanged = coalesce(() => changeListeners.forEach((listener) => listener()), 100);
