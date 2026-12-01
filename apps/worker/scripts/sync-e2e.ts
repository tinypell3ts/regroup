// The sync scenarios, run by simulated devices against the running
// Worker: start `bun run dev` first, then `bun run sync-e2e`. Each device
// has its own SQLite (in memory) and its own sync client, talking to the
// Worker over real WebSockets, as two devices of one test account in a
// space of its own (`test-account.ts`); SYNC_URL picks the Worker.
import { AccountClient, FIRST_PROJECT_NAME, FileSync, LocalStore, SyncClient, firstProjectId, keyBetween, moveTo, type FileServer, type LocalFiles, type SyncStatus } from "@regroup/core";
import * as Y from "yjs";
import { bunSql } from "@regroup/core/test-sql";
import { HTTP_BASE, SYNC_BASE, testAccount } from "./test-account";

const { token, userId, spaceId } = await testAccount("Sync test");

type Device = Readonly<{ name: string; store: LocalStore; sync: SyncClient; status: () => SyncStatus }>;

async function device(name: string): Promise<Device> {
  const store = await LocalStore.open(bunSql(), { spaceId, userId });
  let status: SyncStatus = "offline";
  const sync = new SyncClient(store, {
    url: `${SYNC_BASE}/spaces/${spaceId}/sync`,
    token,
    onStatus: (s) => (status = s),
    onError: (e) => console.error(`${name}:`, e),
  });
  return { name, store, sync, status: () => status };
}

async function until(what: string, ready: () => boolean | Promise<boolean>, ms = 5000): Promise<number> {
  const started = performance.now();
  while (!(await ready())) {
    if (performance.now() - started > ms) throw new Error(`timed out waiting until ${what}`);
    await Bun.sleep(5);
  }
  return performance.now() - started;
}

const synced = (...devices: Device[]) => until("synced", () => devices.every((d) => d.status() === "synced"));
// The fields these scenarios edit.
const itemOn = async (d: Device, id: string) => {
  const item = (await d.store.items()).find((i) => i.id === id);
  return item && { id: item.id, title: item.title, status: item.status };
};
const pause = () => Bun.sleep(20); // so edits made one after the other get later clock readings

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failures++;
}

const a = await device("device_a");
const b = await device("device_b");
a.sync.start();
b.sync.start();
await synced(a, b);
check("two devices connect and catch up", true);

// A new space has no projects: both devices make First project at once,
// with the id they each work out from the space's, and end up with one.
const firstId = await firstProjectId(spaceId);
const made = await Promise.all([a, b].map((d) => d.store.ensureProject(firstId, FIRST_PROJECT_NAME)));
a.sync.changed();
b.sync.changed();
await synced(a, b);
const projectsOn = async (d: Device) => (await d.store.projects()).map((p) => `${p.id} ${p.title}`).join();
check("both make First project in a new space at once", made.every(Boolean));
check("and both end up with the one project", (await projectsOn(a)) === `${firstId} ${FIRST_PROJECT_NAME}` && (await projectsOn(b)) === (await projectsOn(a)));

// Online: an edit on one appears on the other within a second.
const id = await a.store.create("item", { title: "Get quotes", status: "todo" });
a.sync.changed();
const ms = await until("B has A's item", async () => (await itemOn(b, id))?.title === "Get quotes");
check(`an item added on A reaches B in ${Math.round(ms)}ms (under a second)`, ms < 1000);

// Both offline, different fields: both edits kept.
a.sync.stop();
b.sync.stop();
await a.store.edit("item", id, { title: "Get three quotes" });
await pause();
await b.store.edit("item", id, { status: "in_progress" });
a.sync.start();
b.sync.start();
await synced(a, b);
await until("both have both edits", async () => (await itemOn(a, id))?.status === "in_progress" && (await itemOn(b, id))?.title === "Get three quotes");
const both = { id, title: "Get three quotes", status: "in_progress" };
check("different fields edited offline on each: both kept on A", JSON.stringify(await itemOn(a, id)) === JSON.stringify(both));
check("different fields edited offline on each: both kept on B", JSON.stringify(await itemOn(b, id)) === JSON.stringify(both));

// Both offline, the same field: the later edit wins, whichever reconnects first.
for (const laterFirst of [false, true]) {
  a.sync.stop();
  b.sync.stop();
  await a.store.edit("item", id, { title: "A's title" });
  await pause();
  await b.store.edit("item", id, { title: "B's title" });
  const [first, second] = laterFirst ? [b, a] : [a, b];
  first.sync.start();
  await synced(first);
  second.sync.start();
  await synced(second);
  await until("both have B's title", async () => (await itemOn(a, id))?.title === "B's title" && (await itemOn(b, id))?.title === "B's title");
  check(`the same field edited offline on each, ${laterFirst ? "later" : "earlier"} edit reconnecting first: the later edit wins on both`, true);
}

// Reordering: both offline, each moves items in the same project's list.
const project = await a.store.create("project", { title: `E2E ${Date.now()}` });
let key: string | null = null;
const ids: string[] = [];
for (const title of ["One", "Two", "Three", "Four", "Five"]) {
  key = keyBetween(key, null);
  ids.push(await a.store.create("item", { title, project_id: project, sort_key: key }));
}
a.sync.changed();
await until("B has the project's five items", async () => (await b.store.projectItems(project)).length === 5);
const move = async (d: Device, id: string, toIndex: number) => {
  const placement = moveTo(await d.store.projectItems(project), id, toIndex);
  await d.store.edit("item", id, { sort_key: placement.key });
  for (const row of placement.rekey) await d.store.edit("item", row.id, { sort_key: row.key });
};
a.sync.stop();
b.sync.stop();
await move(a, ids[4] ?? "", 0); // Five to the top
await move(a, ids[2] ?? "", 1); // Three second
await move(b, ids[0] ?? "", 4); // One to the bottom
await move(b, ids[2] ?? "", 1); // Three second, on B too: the same gap from both sides
a.sync.start();
b.sync.start();
await synced(a, b);
const orderOn = async (d: Device) => (await d.store.projectItems(project)).map((i) => i.title).join(", ");
await until("both show the same order", async () => (await orderOn(a)) === (await orderOn(b)));
const order = await orderOn(a);
check(`reordering the same list on both while offline gives one order everywhere ("${order}")`, order === (await orderOn(b)));
check("and no item is lost or doubled", [...order.split(", ")].sort().join() === ["Five", "Four", "One", "Three", "Two"].join());

// Labels: both offline, each adds a different label to the same item.
const first = ids[0] ?? "";
const urgent = await a.store.create("label", { name: `Urgent ${Date.now()}`, color: "#eb5757" });
const garden = await a.store.create("label", { name: `Garden ${Date.now()}`, color: "#4cb782" });
a.sync.changed();
await until("B has both labels", async () => (await b.store.labels()).filter((l) => l.id === urgent || l.id === garden).length === 2);
a.sync.stop();
b.sync.stop();
await a.store.addLabel(first, urgent);
await b.store.addLabel(first, garden);
a.sync.start();
b.sync.start();
await synced(a, b);
const labelsOn = async (d: Device) => [...((await d.store.itemLabels()).get(first) ?? [])].sort().join();
await until("both have both labels on the item", async () => (await labelsOn(a)) === [urgent, garden].sort().join() && (await labelsOn(b)) === (await labelsOn(a)));
check("different labels added to one item on both while offline: both kept", true);

// Deleting: a project deleted on one disappears on the other, and comes back when restored.
// A space keeps its last project, so the test's space gets another first.
await a.store.create("project", { title: "Kept" });
await a.store.remove("project", project);
a.sync.changed();
await until("B no longer lists the project", async () => !(await b.store.projects()).some((p) => p.id === project));
check("a project deleted on A disappears on B", (await b.store.trash()).some((t) => t.id === project));
await a.store.restore("project", project);
a.sync.changed();
await until("B lists the project again, with its items", async () => (await b.store.projects()).some((p) => p.id === project) && (await b.store.projectItems(project)).length === 5);
check("and restoring it on A brings it back on B with its items", true);
// Tidy up: the test project goes to the Trash and the test labels are deleted, though the space is the test's own.
await a.store.remove("project", project);
for (const label of [urgent, garden]) await a.store.edit("label", label, { deleted_at: new Date().toISOString() });
a.sync.changed();

// Documents: a fresh document for each run, so its text is known.
const docId = `e2e-${Date.now()}`;
const docA = new Y.Doc();
const docB = new Y.Doc();
a.sync.attachDoc(docId, docA);
b.sync.attachDoc(docId, docB);
const text = (doc: Y.Doc) => doc.getText("body").toString();
const same = () => text(docA) === text(docB);

// Both typing at the same moment, before either sees the other's edit.
docA.getText("body").insert(0, "Alpha. ");
docB.getText("body").insert(0, "Beta. ");
await until("both documents match", same);
check(`typing on both at once merges, nothing lost ("${text(docA)}")`, text(docA).includes("Alpha. ") && text(docA).includes("Beta. "));

// Both offline, both editing, then reconnecting.
a.sync.stop();
b.sync.stop();
docA.getText("body").insert(docA.getText("body").length, "Written on A offline. ");
docB.getText("body").insert(0, "Written on B offline. ");
a.sync.start();
b.sync.start();
await until("both documents match again", () => same() && text(docA).includes("on B offline") && text(docB).includes("on A offline"));
check("editing on both while offline merges on reconnecting, nothing lost", ["Alpha. ", "Beta. ", "Written on A offline. ", "Written on B offline. "].every((t) => text(docA).includes(t)));

// Words written offline in a note that isn't open on either device.
const savedText = async (d: Device, docId: string) => {
  const doc = new Y.Doc();
  const saved = await d.store.loadDoc(docId);
  if (saved) Y.applyUpdate(doc, saved);
  return text(doc);
};
const note = await a.store.create("note", { title: `Venues ${Date.now()}` });
a.sync.changed();
await until("B has A's note", async () => (await b.store.note(note)) !== undefined);
a.sync.stop();
const written = new Y.Doc();
written.getText("body").insert(0, "The barn, the lake.");
await a.store.mergeDoc(note, Y.encodeStateAsUpdate(written));
a.sync.start();
await until("B has the note's words", async () => (await savedText(b, note)) === "The barn, the lake.");
check("words written offline in a note since closed reach the other device, without it open there", true);

// Files: kept on a device that can't reach the server, sent once it can, fetched by another.
const folder = (): LocalFiles => {
  const kept = new Map<string, Uint8Array<ArrayBuffer>>();
  return {
    has: async (hash) => kept.has(hash),
    read: async (hash) => kept.get(hash) ?? new Uint8Array(),
    write: async (hash, bytes) => void kept.set(hash, bytes),
  };
};
const worker = new AccountClient(HTTP_BASE);
let reachable = false;
const serverFor = (): FileServer => ({
  upload: async (hash, bytes) => {
    if (!reachable) throw new TypeError("Load failed");
    return worker.uploadFile(token, spaceId, hash, bytes);
  },
  download: (hash) => worker.downloadFile(token, spaceId, hash),
});
const filesA = new FileSync(a.store, folder(), serverFor());
const filesB = new FileSync(b.store, folder(), serverFor());
const scan = new TextEncoder().encode(`A scan, ${Date.now()}`);
const scanHash = await filesA.keep(scan);
await filesA.sendWaiting();
check("a file kept offline waits to be sent", (await a.store.waitingUploads()).some((w) => w.hash === scanHash));
check("and another device can't fetch it yet", (await filesB.get(scanHash)) === undefined);
reachable = true;
await filesA.sendWaiting();
check("once the server's reachable, it's sent", !(await a.store.waitingUploads()).some((w) => w.hash === scanHash));
const fetchedScan = await filesB.get(scanHash);
check("and the other device fetches it, exactly", fetchedScan !== undefined && new TextDecoder().decode(fetchedScan) === new TextDecoder().decode(scan));

// A device installed fresh gets everything.
const c = await device("device_c");
const docC = new Y.Doc();
c.sync.attachDoc(docId, docC);
c.sync.start();
await synced(c);
check("a fresh device gets every change", JSON.stringify(await itemOn(c, id)) === JSON.stringify(await itemOn(a, id)));
await until("the fresh device has the document", () => text(docC) === text(docA));
check("a fresh device gets the document", true);
await until("the fresh device has the note's words", async () => (await savedText(c, note)) === "The barn, the lake.");
check("and every note's words, without opening them", true);

for (const d of [a, b, c]) d.sync.stop();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
