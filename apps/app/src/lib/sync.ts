import { SyncClient, type SyncStatus } from "@tiny-planner/core";
import { DEV_SPACE_ID, openStore } from "./store";

// On Android, `adb reverse tcp:8787 tcp:8787` makes the phone's own
// 127.0.0.1:8787 reach this computer. Android 17 blocks apps from other
// machines on the local network without a permission, but not from
// loopback.
const base = import.meta.env.VITE_SYNC_URL ?? "ws://127.0.0.1:8787";

const statusListeners = new Set<(status: SyncStatus) => void>();
const changeListeners = new Set<() => void>();

/** Calls `listener` whenever the sync status changes; returns a function that stops it. */
export function onSyncStatus(listener: (status: SyncStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/** Calls `listener` whenever another device's changes have been applied. */
export function onRemoteChanges(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

let starting: Promise<SyncClient> | undefined;

// One sync client for the whole app, started once (React's StrictMode
// mounts effects twice). It reconnects at once when the app comes back
// to the foreground or the network returns.
export function startSync(): Promise<SyncClient> {
  starting ??= openStore().then((store) => {
    const token = import.meta.env.VITE_DEV_TOKEN;
    if (!token) throw new Error("VITE_DEV_TOKEN isn't set: copy apps/app/.env.example to apps/app/.env");
    const client = new SyncClient(store, {
      url: `${base}/spaces/${DEV_SPACE_ID}/sync`,
      token,
      onStatus: (status) => statusListeners.forEach((listener) => listener(status)),
      onRemoteChanges: () => changeListeners.forEach((listener) => listener()),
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
