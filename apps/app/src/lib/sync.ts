import { SyncClient, type SyncOptions, type SyncStatus } from "@regroup/core";
import { useEffect, useState } from "react";
import { fetchPreviews, sendWaitingFiles } from "./files";
import { keepPlaced } from "./places";
import { SYNC_BASE } from "./server";
import { keychain } from "./session-token";
import { currentSpaceId, openStore, storeChanged } from "./store";
import { whenOpened } from "./startup";

// The device syncs every space it's in: the one on screen, which the UI
// hears about, and the others in the background, so each is up to date
// when you switch to it. Each client reconnects at once when the app
// comes back to the foreground or the network returns.

const statusListeners = new Set<(status: SyncStatus) => void>();

/** Calls `listener` whenever the shown space's sync status changes; returns a function that stops it. */
export function onSyncStatus(listener: (status: SyncStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

const clients = new Map<string, Promise<SyncClient>>();

function connect(spaceId: string, hooks: Pick<SyncOptions, "onStatus" | "onRemoteChanges">): Promise<SyncClient> {
  let client = clients.get(spaceId);
  if (!client) {
    // Once the app has opened, so syncing's reads and writes don't slow What's on's first draw.
    client = whenOpened()
      .then(() => Promise.all([openStore(spaceId), keychain.get()]))
      .then(([store, token]) => {
        if (!token) throw new Error("not signed in");
        const sync = new SyncClient(store, {
          url: `${SYNC_BASE}/spaces/${spaceId}/sync`,
          token,
          ...hooks,
          // Whenever it's caught up with the server, files added offline
          // go too, previews of photos added elsewhere come, and anything in
          // no project goes to the Bin (and an empty space gets a project).
          onStatus: (status) => {
            hooks.onStatus?.(status);
            if (status !== "synced") return;
            sendWaitingFiles(spaceId);
            fetchPreviews(spaceId);
            keepPlaced(spaceId, sync).catch((e: unknown) => console.error(`keeping ${spaceId} in projects:`, e));
          },
          onError: (error) => console.error(`sync ${spaceId}:`, error),
        });
        const wake = () => sync.wake();
        window.addEventListener("focus", wake);
        window.addEventListener("online", wake);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") wake();
        });
        sync.start();
        return sync;
      });
    clients.set(spaceId, client);
  }
  return client;
}

/** The shown space's sync client, started once (React's StrictMode mounts effects twice). */
export function startSync(): Promise<SyncClient> {
  const spaceId = currentSpaceId();
  if (!spaceId) return Promise.reject(new Error("no space is open yet"));
  return connect(spaceId, {
    onStatus: (status) => {
      statusListeners.forEach((listener) => listener(status));
      // Acknowledgements empty the outbox.
      storeChanged();
    },
    onRemoteChanges: storeChanged,
  });
}

/** Syncs the spaces that aren't on screen, in the background. */
export function syncOtherSpaces(spaceIds: readonly string[]): void {
  for (const spaceId of spaceIds) {
    if (spaceId === currentSpaceId()) continue;
    connect(spaceId, {}).catch((e: unknown) => console.error(`sync ${spaceId}:`, e));
  }
}

/** Stops syncing every space: the session has ended, or you're signing out. */
export function stopSync(): void {
  for (const client of clients.values()) void client.then((sync) => sync.stop()).catch(() => undefined);
}

/** The shown space's sync client, once it's started, and its status, kept current. */
export function useSync(): { sync: SyncClient | undefined; status: SyncStatus } {
  const [sync, setSync] = useState<SyncClient>();
  const [status, setStatus] = useState<SyncStatus>("offline");
  useEffect(() => {
    startSync()
      .then((client) => {
        setSync(client);
        setStatus(client.status);
      })
      .catch((e: unknown) => console.error("sync:", e));
    return onSyncStatus(setStatus);
  }, []);
  return { sync, status };
}
