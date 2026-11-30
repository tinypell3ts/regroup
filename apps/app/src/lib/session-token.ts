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

/**
 * The token sync connects with, read from the keychain. Until signing in
 * exists, a development build puts its development token there first, so
 * sync already reads the token from where a real session will be kept.
 */
export async function syncToken(from: Keychain, devToken: string | undefined): Promise<string | undefined> {
  const saved = await from.get();
  if (!devToken || saved === devToken) return saved ?? undefined;
  await from.save(devToken);
  return devToken;
}
