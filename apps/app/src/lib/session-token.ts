import { invoke } from "@tauri-apps/api/core";

// The session token lives in the operating system's keychain, through
// the Tauri shell (src-tauri/src/secrets.rs), never in SQLite or the web
// view's storage.

export type Keychain = {
  get(): Promise<string | null>;
  save(token: string): Promise<void>;
  forget(): Promise<void>;
};

export const keychain: Keychain = {
  get: () => invoke<string | null>("session_token_get"),
  save: (token) => invoke("session_token_set", { token }),
  forget: () => invoke("session_token_delete"),
};

