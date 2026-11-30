import { AccountClient, FileSync, MAX_FILE_BYTES, isPhoto, type Attachment, type FileServer, type LocalFiles } from "@regroup/core";
import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import { HTTP_BASE } from "./server";
import { keychain } from "./session-token";
import { change } from "./change";
import { makePreview } from "./previews";
import { currentSpaceId, onStoreChanged, openStore, storeChanged } from "./store";

// Each space's files on this device: kept by hash in the app's own folder
// (src-tauri/src/files.rs), queued to send, and fetched the first time
// they're wanted. Bytes cross to the Rust shell as they are, not as JSON.

/** Files kept on this device in a folder of their own: a space's, by its id. */
export function localFiles(space: string): LocalFiles {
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
    files = openStore(spaceId).then(
      (store) => new FileSync(store, localFiles(spaceId), fileServer(spaceId), (hash, failure) => console.warn(`sending file ${hash.slice(0, 8)}:`, failure)),
    );
    syncs.set(spaceId, files);
  }
  return files;
}

/** Sends a space's waiting files, if it can; offline, they wait. */
export function sendWaitingFiles(spaceId = currentSpaceId()): void {
  filesOf(spaceId)
    .then((files) => files.sendWaiting())
    // Sent or refused, a file's "Not saved online yet" changes.
    .then(storeChanged)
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

/**
 * Gives a project a photo: kept on this device and queued to send, its
 * preview first, as for a note's photo. Says why not, if it can't.
 */
export async function setProjectPhoto(projectId: string, photo: File): Promise<string | undefined> {
  if (photo.size > MAX_FILE_BYTES) return `${photo.name} is too big: files can be up to 25 MB`;
  if (!isPhoto(photo.type)) return `${photo.name} isn't a photo`;
  const files = await filesOf();
  const preview = await makePreview(photo);
  const previewHash = preview ? await files.keep(preview) : null;
  const hash = await files.keep(new Uint8Array(await photo.arrayBuffer()));
  await change((store) => store.setProjectPhoto(projectId, { hash, previewHash }));
  sendWaitingFiles();
  return undefined;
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

declare global {
  interface Window {
    /** On Android, opens a file through the app's file provider. */
    RegroupFiles?: { open(path: string, mime: string): boolean };
  }
}

/**
 * Opens a note's file in the device's own app for it, fetching it first
 * if this device hasn't got it. "not yet" if the server hasn't got it
 * either; "no app" if nothing on the device opens it.
 */
export async function openFile(file: Attachment): Promise<"opened" | "not yet" | "no app"> {
  const spaceId = currentSpaceId();
  if (!spaceId || !file.fileHash) return "not yet";
  if ((await (await filesOf(spaceId)).get(file.fileHash)) === undefined) return "not yet";
  const path = await invoke<string>("file_open_copy", { space: spaceId, hash: file.fileHash, name: file.name ?? "file" });
  if (window.RegroupFiles) return window.RegroupFiles.open(path, file.mime ?? "") ? "opened" : "no app";
  await openPath(path);
  return "opened";
}

/**
 * A file's bytes as an address an <img> can show, from this device or
 * fetched; undefined until it's here, or if the server hasn't got it yet.
 */
export function useFileUrl(hash: string | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!hash) return;
    let made: string | undefined;
    let live = true;
    let trying = false;
    const load = () => {
      if (made || trying) return;
      trying = true;
      filesOf()
        .then((files) => files.get(hash))
        .then((bytes) => {
          if (!live || !bytes) return;
          made = URL.createObjectURL(new Blob([bytes]));
          setUrl(made);
        })
        // Offline, say: it's tried again when something changes.
        .catch(() => undefined)
        .finally(() => (trying = false));
    };
    load();
    // Not here yet: try again when previews arrive, or anything changes.
    const stop = onStoreChanged(load);
    return () => {
      live = false;
      stop();
      setUrl(undefined);
      if (made) URL.revokeObjectURL(made);
    };
  }, [hash]);
  return url;
}

/** Deletes every file on the device: on signing out, or another account signing in. */
export function deleteAllFiles(): Promise<void> {
  return invoke("files_delete_all");
}
