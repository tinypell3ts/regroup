// Where the Worker is. In development it's `wrangler dev` on this
// computer; on Android, `adb reverse tcp:8787 tcp:8787` makes the phone's
// own 127.0.0.1:8787 reach it (Android 17 blocks apps from other machines
// on the local network without a permission, but not from loopback).
export const SYNC_BASE = import.meta.env.VITE_SYNC_URL ?? "ws://127.0.0.1:8787";
export const HTTP_BASE = SYNC_BASE.replace(/^ws/, "http");
