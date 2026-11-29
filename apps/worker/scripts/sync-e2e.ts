// The sync spike's acceptance scenarios, run by simulated devices against
// the running Worker: start `bun run dev` first, then `bun run sync-e2e`.
// Each device has its own SQLite (in memory) and its own sync client,
// talking to the Worker over real WebSockets. It adds a few test items
// to the local development space.
import { LocalStore, SyncClient, type SyncStatus } from "@tiny-planner/core";
import * as Y from "yjs";
import { bunSql } from "@tiny-planner/core/test-sql";

const base = process.env.SYNC_URL ?? "ws://127.0.0.1:8787";
const token = process.env.DEV_TOKEN ?? "";
const spaceId = /"DEV_SPACE_ID":\s*"([^"]+)"/.exec(await Bun.file(`${import.meta.dir}/../wrangler.jsonc`).text())?.[1] ?? "";
if (!token) throw new Error("DEV_TOKEN isn't set: copy .env.example to .env and fill it in");

type Device = Readonly<{ name: string; store: LocalStore; sync: SyncClient; status: () => SyncStatus }>;

async function device(name: string): Promise<Device> {
  const store = await LocalStore.open(bunSql(), { spaceId, userId: name });
  let status: SyncStatus = "offline";
  const sync = new SyncClient(store, {
    url: `${base}/spaces/${spaceId}/sync`,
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

// A device installed fresh gets everything.
const c = await device("device_c");
const docC = new Y.Doc();
c.sync.attachDoc(docId, docC);
c.sync.start();
await synced(c);
check("a fresh device gets every change", JSON.stringify(await itemOn(c, id)) === JSON.stringify(await itemOn(a, id)));
await until("the fresh device has the document", () => text(docC) === text(docA));
check("a fresh device gets the document", true);

for (const d of [a, b, c]) d.sync.stop();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
