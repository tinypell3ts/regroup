import { AccountClient, FileSync, type FileServer, type LocalFiles } from "@regroup/core";
import { invoke } from "@tauri-apps/api/core";
import { HTTP_BASE } from "./server";
import { keychain } from "./session-token";
import { currentSpaceId, openStore } from "./store";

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

/** Deletes every file on the device: on signing out, or another account signing in. */
export function deleteAllFiles(): Promise<void> {
  return invoke("files_delete_all");
}
