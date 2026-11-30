import { Shared, type SharedFile } from "@regroup/core";
import { invoke } from "@tauri-apps/api/core";

// What another app shared to Regroup, from Android's share menu. The
// Android side keeps it until the page takes it, through
// window.RegroupShare, and tells an open page with a "regroup-shared"
// event. Elsewhere there's never anything to take.

declare global {
  interface Window {
    RegroupShare?: { take(): string | null };
  }
}

/** What was shared, once: taking it hands it over. */
export function takeShared(): Shared | undefined {
  const raw = window.RegroupShare?.take();
  if (!raw) return undefined;
  try {
    const parsed = Shared.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/** A shared photo or file, read from the copy the Android side made. */
export async function sharedFile(file: SharedFile): Promise<File> {
  const bytes = new Uint8Array(await invoke<ArrayBuffer>("shared_file_read", { path: file.path }));
  return new File([bytes], file.name, { type: file.mime });
}

/** Clears the copies of what was shared, once saved or not wanted. */
export function clearShared(): void {
  invoke("shared_files_clear").catch(() => undefined);
}

/** Calls `listener` when something is shared while the app is open; returns a function that stops it. */
export function onShared(listener: () => void): () => void {
  window.addEventListener("regroup-shared", listener);
  return () => window.removeEventListener("regroup-shared", listener);
}
