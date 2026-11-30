import { SyncClient, type SyncStatus } from "@regroup/core";
import { SYNC_BASE } from "./server";
import { keychain } from "./session-token";
import { currentSpaceId, openStore, storeChanged } from "./store";

const statusListeners = new Set<(status: SyncStatus) => void>();

/** Calls `listener` whenever the sync status changes; returns a function that stops it. */
export function onSyncStatus(listener: (status: SyncStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

let starting: Promise<SyncClient> | undefined;

// One sync client for the whole app, started once (React's StrictMode
// mounts effects twice). It reconnects at once when the app comes back
// to the foreground or the network returns.
export function startSync(): Promise<SyncClient> {
  starting ??= Promise.all([openStore(), keychain.get()]).then(([store, token]) => {
    if (!token) throw new Error("not signed in");
    const client = new SyncClient(store, {
      url: `${SYNC_BASE}/spaces/${currentSpaceId()}/sync`,
      token,
      onStatus: (status) => {
        statusListeners.forEach((listener) => listener(status));
        // Acknowledgements empty the outbox.
        storeChanged();
      },
      onRemoteChanges: storeChanged,
      onError: (error) => console.error("sync:", error),
    });
    const wake = () => client.wake();
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") wake();
    });
    client.start();
    return client;
  });
  return starting;
}

/** Stops syncing: the session has ended. */
export function stopSync(): void {
  void starting?.then((client) => client.stop()).catch(() => undefined);
}
