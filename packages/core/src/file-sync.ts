import { AccountError } from "./account-client";
import { isFileHash } from "./files";
import type { LocalStore } from "./store";

// A space's files on a device: each kept in the device's own folder by
// the SHA-256 of its content, sent to the server when it can be, and
// fetched from it the first time it's wanted. Files added offline wait in
// the store's upload queue until the next send.

/** The device's own folder of files, by hash. */
export type LocalFiles = Readonly<{
  has(hash: string): Promise<boolean>;
  read(hash: string): Promise<Uint8Array<ArrayBuffer>>;
  write(hash: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
}>;

/** The space's files on the server. */
export type FileServer = Readonly<{
  upload(hash: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  /** Undefined if it isn't there, or not yet. */
  download(hash: string): Promise<Uint8Array<ArrayBuffer> | undefined>;
}>;

/** The SHA-256 of some bytes, as 64 lower-case hex characters. */
export async function hashOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Refusals that sending again won't change: too big, a full space, or
// content that doesn't match its hash.
const FOR_GOOD = new Set([400, 413, 507]);

export class FileSync {
  private sending: Promise<void> | undefined;
  private again = false;
  // Hashes known to be on this device, so asking again costs nothing.
  private readonly here = new Set<string>();

  constructor(
    private readonly store: LocalStore,
    private readonly files: LocalFiles,
    private readonly server: FileServer,
    /** Told when a file couldn't be sent for now, and why, so it can be looked into. */
    private readonly onFailure: (hash: string, failure: unknown) => void = () => {},
  ) {}

  /** Keeps a file on this device and queues it to send; returns its hash. */
  async keep(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const hash = await hashOf(bytes);
    if (!(await this.has(hash))) await this.files.write(hash, bytes);
    this.here.add(hash);
    await this.store.queueUpload(hash);
    return hash;
  }

  /**
   * Sends every queued file, oldest first, stopping at the first that
   * can't go now (offline, say) to try again next time. Called again while
   * sending, it sends once more when done, so nothing queued is missed.
   */
  sendWaiting(): Promise<void> {
    if (this.sending) {
      this.again = true;
      return this.sending;
    }
    this.sending = (async () => {
      do {
        this.again = false;
        await this.sendOnce();
      } while (this.again);
    })().finally(() => {
      this.sending = undefined;
    });
    return this.sending;
  }

  /**
   * A file's bytes: from this device, or fetched from the server and kept.
   * Undefined if the server hasn't got it yet. Fetched bytes that don't
   * match their hash are refused.
   */
  async get(hash: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
    if (!isFileHash(hash)) throw new Error("not a file's hash");
    if (await this.has(hash)) return this.files.read(hash);
    const bytes = await this.server.download(hash);
    if (bytes === undefined) return undefined;
    if ((await hashOf(bytes)) !== hash) throw new Error("the file arrived damaged");
    await this.files.write(hash, bytes);
    this.here.add(hash);
    return bytes;
  }

  private async has(hash: string): Promise<boolean> {
    if (this.here.has(hash)) return true;
    const found = await this.files.has(hash);
    if (found) this.here.add(hash);
    return found;
  }

  /**
   * Fetches whichever of these files this device hasn't got, so they're
   * there offline: every note's photo previews, say. Those not on the
   * server yet are skipped for next time; offline, it stops. Returns how
   * many arrived.
   */
  async fetchMissing(hashes: readonly string[]): Promise<number> {
    let fetched = 0;
    for (const hash of hashes) {
      if (!isFileHash(hash) || (await this.has(hash))) continue;
      try {
        if ((await this.get(hash)) !== undefined) fetched++;
      } catch (failure) {
        // Damaged on the way: the next attempt fetches it again.
        if (failure instanceof Error && failure.message === "the file arrived damaged") continue;
        break;
      }
    }
    return fetched;
  }

  private async sendOnce(): Promise<void> {
    for (const { hash, refused } of await this.store.waitingUploads()) {
      if (refused !== null) continue;
      try {
        await this.server.upload(hash, await this.files.read(hash));
        await this.store.uploaded(hash);
      } catch (failure) {
        if (failure instanceof AccountError && FOR_GOOD.has(failure.status)) {
          await this.store.uploaded(hash, failure.message);
          continue;
        }
        // Offline, signed out or busy: the rest wait for next time.
        this.onFailure(hash, failure);
        return;
      }
    }
  }
}
