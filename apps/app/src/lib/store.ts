import { LocalStore } from "@regroup/core";
import { tauriSql } from "./sql";

// The space the app shows, and who's editing it: set once the app knows
// who's signed in, before anything opens the store.
let current: { spaceId: string; userId: string } | undefined;
let opening: Promise<LocalStore> | undefined;

export function openSpace(spaceId: string, userId: string): void {
  current = { spaceId, userId };
}

/** The space the store is for, once one is set. */
export function currentSpaceId(): string | undefined {
  return current?.spaceId;
}

// Opened once for the whole app, from the space's own database: opening
// runs migrations, which mustn't run twice at the same time (React's
// StrictMode mounts effects twice).
export function openStore(): Promise<LocalStore> {
  if (!current) return Promise.reject(new Error("no space is open yet"));
  opening ??= LocalStore.open(tauriSql(current.spaceId), current);
  return opening;
}

const changeListeners = new Set<() => void>();

/** Calls `listener` whenever the store's data may have changed; returns a function that stops it. */
export function onStoreChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/** Tells every live query to read the store again. */
export function storeChanged(): void {
  changeListeners.forEach((listener) => listener());
}
