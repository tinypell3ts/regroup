import { AccountClient, FileSync, MAX_FILE_BYTES, isPhoto, type FileServer, type LocalFiles } from "@regroup/core";
import { invoke } from "@tauri-apps/api/core";
import { HTTP_BASE } from "./server";
import { keychain } from "./session-token";
import { change } from "./change";
import { makePreview } from "./previews";
import { currentSpaceId, openStore, storeChanged } from "./store";

// Each space's files on this device: kept by hash in the app's own folder
// (src-tauri/src/files.rs), queued to send, and fetched the first time
// they're wanted. Bytes cross to the Rust shell as they are, not as JSON.

function localFiles(space: string): LocalFiles {
  return {
    has: (hash) => invoke<boolean>("file_has", { space, hash }),
    read: async (hash) => new Uint8Array(await invoke<ArrayBuffer>("file_read", { space, hash })),
    write: (hash, bytes) => invoke("file_write", bytes, { headers: { "regroup-space": space, "regroup-hash": hash } }),
  };
}

const worker = new AccountClient(HTTP_BASE);

// Sent and fetched as whoever's signed in.
function fileServer(spaceId: string): FileServer {
  const token = async () => {
    const signedIn = await keychain.get();
    if (!signedIn) throw new Error("not signed in");
    return signedIn;
  };
  return {
    upload: async (hash, bytes) => worker.uploadFile(await token(), spaceId, hash, bytes),
    download: async (hash) => worker.downloadFile(await token(), spaceId, hash),
  };
}

const syncs = new Map<string, Promise<FileSync>>();

/** A space's files (the one shown, unless another is named), opened once. */
export function filesOf(spaceId = currentSpaceId()): Promise<FileSync> {
  if (!spaceId) return Promise.reject(new Error("no space is open yet"));
  let files = syncs.get(spaceId);
  if (!files) {
    files = openStore(spaceId).then((store) => new FileSync(store, localFiles(spaceId), fileServer(spaceId)));
    syncs.set(spaceId, files);
  }
  return files;
}

/** Sends a space's waiting files, if it can; offline, they wait. */
export function sendWaitingFiles(spaceId = currentSpaceId()): void {
  filesOf(spaceId)
    .then((files) => files.sendWaiting())
    .catch((e: unknown) => console.error("sending files:", e));
}

/**
 * Adds files to a note: each kept on this device at once and queued to
 * send, a photo's preview first so other devices see it sooner. Returns
 * what couldn't be added, in everyday words.
 */
export async function addFiles(noteId: string, picked: readonly File[]): Promise<string[]> {
  const files = await filesOf();
  const problems: string[] = [];
  for (const file of picked) {
    if (file.size > MAX_FILE_BYTES) {
      problems.push(`${file.name} is too big: files can be up to 25 MB`);
      continue;
    }
    const mime = file.type || "application/octet-stream";
    const preview = isPhoto(mime) ? await makePreview(file) : undefined;
    const previewHash = preview ? await files.keep(preview) : undefined;
    const hash = await files.keep(new Uint8Array(await file.arrayBuffer()));
    await change((store) => store.attach(noteId, { hash, name: file.name || "Untitled", mime, size: file.size, ...(previewHash ? { previewHash } : {}) }));
  }
  sendWaitingFiles();
  return problems;
}

// One fetch at a time per space; asked again meanwhile, it's already on it.
const fetching = new Set<string>();

/** Fetches the photo previews a space's notes have and this device lacks, so they show offline. */
export function fetchPreviews(spaceId = currentSpaceId()): void {
  if (!spaceId || fetching.has(spaceId)) return;
  fetching.add(spaceId);
  Promise.all([filesOf(spaceId), openStore(spaceId)])
    .then(async ([files, store]) => {
      if ((await files.fetchMissing(await store.previewHashes())) > 0) storeChanged();
    })
    .catch((e: unknown) => console.error("fetching previews:", e))
    .finally(() => fetching.delete(spaceId));
}

/** Deletes every file on the device: on signing out, or another account signing in. */
export function deleteAllFiles(): Promise<void> {
  return invoke("files_delete_all");
}
