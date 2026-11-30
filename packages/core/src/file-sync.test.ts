import { describe, expect, test } from "bun:test";
import { AccountError } from "./account-client";
import { FileSync, hashOf, type FileServer, type LocalFiles } from "./file-sync";
import { LocalStore } from "./store";
import { bunSql } from "./test-sql";

// A device's folder, and a server that keeps what it's sent and can be
// made to fail.
function setup() {
  const kept = new Map<string, Uint8Array<ArrayBuffer>>();
  const files: LocalFiles = {
    has: async (hash) => kept.has(hash),
    read: async (hash) => {
      const bytes = kept.get(hash);
      if (!bytes) throw new Error("no such file here");
      return bytes;
    },
    write: async (hash, bytes) => void kept.set(hash, bytes),
  };
  const stored = new Map<string, Uint8Array<ArrayBuffer>>();
  const server = {
    failWith: undefined as Error | undefined,
    sent: [] as string[],
    upload: async (hash: string, bytes: Uint8Array<ArrayBuffer>) => {
      if (server.failWith) throw server.failWith;
      server.sent.push(hash);
      stored.set(hash, bytes);
    },
    download: async (hash: string) => stored.get(hash),
  } satisfies FileServer & Record<string, unknown>;
  return { kept, files, stored, server };
}

const bytesOf = (text: string) => new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>;

async function deviceWith(files: LocalFiles, server: FileServer) {
  const store = await LocalStore.open(bunSql(), { spaceId: "0193f6c2-7a1e-7c3d-9f00-000000000001", userId: "user_a" });
  return { store, sync: new FileSync(store, files, server) };
}

describe("FileSync", () => {
  test("a file kept on the device is named by its hash and queued, then sent", async () => {
    const { kept, files, server } = setup();
    const { store, sync } = await deviceWith(files, server);
    const hash = await sync.keep(bytesOf("contract"));
    expect(hash).toBe(await hashOf(bytesOf("contract")));
    expect(kept.has(hash)).toBe(true);
    expect(await store.waitingUploads()).toEqual([{ hash, refused: null }]);
    await sync.sendWaiting();
    expect(server.sent).toEqual([hash]);
    expect(await store.waitingUploads()).toEqual([]);
  });

  test("offline, files wait in order, and all go once back online", async () => {
    const { files, server } = setup();
    const { store, sync } = await deviceWith(files, server);
    server.failWith = new TypeError("Load failed");
    const first = await sync.keep(bytesOf("first"));
    const second = await sync.keep(bytesOf("second"));
    await sync.sendWaiting();
    expect((await store.waitingUploads()).map((w) => w.hash)).toEqual([first, second]);
    server.failWith = undefined;
    await sync.sendWaiting();
    expect(server.sent).toEqual([first, second]);
    expect(await store.waitingUploads()).toEqual([]);
  });

  test("a file the server refuses for good says why, and doesn't hold up the rest", async () => {
    const { files, server } = setup();
    const { store, sync } = await deviceWith(files, server);
    const big = await sync.keep(bytesOf("big"));
    const small = await sync.keep(bytesOf("small"));
    const upload = server.upload;
    let calls = 0;
    const picky: FileServer = {
      download: server.download,
      upload: async (hash, bytes) => {
        calls++;
        if (hash === big) throw new AccountError(413, "That file is too big: files can be up to 25 MB");
        return upload(hash, bytes);
      },
    };
    const pickySync = new FileSync(store, files, picky);
    await pickySync.sendWaiting();
    expect(await store.waitingUploads()).toEqual([{ hash: big, refused: "That file is too big: files can be up to 25 MB" }]);
    expect(server.sent).toEqual([small]);
    await pickySync.sendWaiting();
    expect(calls).toBe(2);
  });

  test("signed out, nothing is lost: files wait", async () => {
    const { files, server } = setup();
    const { store, sync } = await deviceWith(files, server);
    server.failWith = new AccountError(401, "You're not signed in");
    const hash = await sync.keep(bytesOf("letter"));
    await sync.sendWaiting();
    expect(await store.waitingUploads()).toEqual([{ hash, refused: null }]);
  });

  test("the same file kept twice is kept and sent once", async () => {
    const { files, server } = setup();
    const { store, sync } = await deviceWith(files, server);
    await sync.keep(bytesOf("photo"));
    await sync.keep(bytesOf("photo"));
    expect(await store.waitingUploads()).toHaveLength(1);
  });

  test("asked to send while sending, it sends what was added meanwhile", async () => {
    const { files, server } = setup();
    const { store, sync } = await deviceWith(files, server);
    await sync.keep(bytesOf("one"));
    const sending = sync.sendWaiting();
    const two = await sync.keep(bytesOf("two"));
    await Promise.all([sending, sync.sendWaiting()]);
    expect(server.sent).toContain(two);
    expect(await store.waitingUploads()).toEqual([]);
  });

  test("another device fetches a file once, keeps it, and refuses damaged bytes", async () => {
    const { files, server, stored } = setup();
    const { sync } = await deviceWith(files, server);
    const hash = await sync.keep(bytesOf("scan"));
    await sync.sendWaiting();
    const other = setup();
    const { sync: otherSync } = await deviceWith(other.files, { upload: server.upload, download: server.download });
    expect(await otherSync.get(hash)).toEqual(bytesOf("scan"));
    expect(other.kept.has(hash)).toBe(true);
    expect(await otherSync.get("f".repeat(64))).toBeUndefined();
    const damaged = "e".repeat(64);
    stored.set(damaged, bytesOf("not what it says"));
    await expect(otherSync.get(damaged)).rejects.toThrow("the file arrived damaged");
    await expect(otherSync.get("../secret")).rejects.toThrow("not a file's hash");
  });
});

describe("fetching what's missing", () => {
  test("fetches only what this device hasn't got, skips what isn't sent yet, and keeps going past damage", async () => {
    const { files, server, stored, kept } = setup();
    const { sync } = await deviceWith(files, server);
    const have = await sync.keep(bytesOf("already here"));
    const there = await hashOf(bytesOf("on the server"));
    stored.set(there, bytesOf("on the server"));
    const damaged = "e".repeat(64);
    stored.set(damaged, bytesOf("not what it says"));
    const notYet = "f".repeat(64);
    expect(await sync.fetchMissing([have, damaged, notYet, there, "nope"])).toBe(1);
    expect(kept.has(there)).toBe(true);
    expect(kept.has(damaged)).toBe(false);
  });

  test("offline, it stops and tries again next time", async () => {
    const { files } = setup();
    const offline: FileServer = { upload: async () => {}, download: async () => Promise.reject(new TypeError("Load failed")) };
    const { sync } = await deviceWith(files, offline);
    expect(await sync.fetchMissing(["a".repeat(64), "b".repeat(64)])).toBe(0);
  });

  test("every live note's photo previews, and no others", async () => {
    const { store } = await deviceWith(setup().files, setup().server);
    const kept = await store.addNote(null, { title: "Venue" });
    const binned = await store.addNote(null, { title: "Old" });
    const photo = { hash: "a".repeat(64), name: "barn.jpg", mime: "image/jpeg", size: 10, previewHash: "b".repeat(64) };
    await store.attach(kept, photo);
    await store.attach(kept, { hash: "c".repeat(64), name: "contract.pdf", mime: "application/pdf", size: 10 });
    const removed = await store.attach(kept, { ...photo, hash: "d".repeat(64), previewHash: "e".repeat(64) });
    await store.detach(removed);
    await store.attach(binned, { ...photo, hash: "f".repeat(64), previewHash: "9".repeat(64) });
    await store.remove("note", binned);
    expect(await store.previewHashes()).toEqual(["b".repeat(64)]);
  });
});

test("a file known to be here isn't looked for again", async () => {
  const { files, server } = setup();
  let looks = 0;
  const counting: LocalFiles = { ...files, has: async (hash) => (looks++, files.has(hash)) };
  const { sync } = await deviceWith(counting, server);
  const hash = await sync.keep(bytesOf("photo"));
  looks = 0;
  await sync.fetchMissing([hash, hash]);
  await sync.get(hash);
  expect(looks).toBe(0);
});

test("a file that can't be sent for now is reported, with why", async () => {
  const { files, server } = setup();
  const store = await LocalStore.open(bunSql(), { spaceId: "0193f6c2-7a1e-7c3d-9f00-000000000001", userId: "user_a" });
  const reported: [string, unknown][] = [];
  const sync = new FileSync(store, files, server, (hash, failure) => reported.push([hash, failure]));
  const offline = new TypeError("Load failed");
  server.failWith = offline;
  const hash = await sync.keep(bytesOf("letter"));
  await sync.sendWaiting();
  expect(reported).toEqual([[hash, offline]]);
});
