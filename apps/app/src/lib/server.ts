// Where the Worker is: the deployed one for a release build, `wrangler
// dev` on this computer for a development build (`tauri:dev`).
// VITE_SYNC_URL in apps/app/.env overrides both, for example to try a
// phone build against `wrangler dev`: on Android, `adb reverse tcp:8787
// tcp:8787` makes the phone's own 127.0.0.1:8787 reach this computer
// (Android 17 blocks apps from other machines on the local network
// without a permission, but not from loopback).
const DEPLOYED = "wss://regroup-sync.andypkitt.workers.dev";
const LOCAL = "ws://127.0.0.1:8787";

export const SYNC_BASE = import.meta.env.VITE_SYNC_URL ?? (import.meta.env.DEV ? LOCAL : DEPLOYED);
export const HTTP_BASE = SYNC_BASE.replace(/^ws/, "http");
