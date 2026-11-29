import type { Item, ItemStatus, LocalStore, SyncClient, SyncStatus } from "@tiny-planner/core";
import { useEffect, useState, type FormEvent } from "react";
import type * as Y from "yjs";
import { ItemRow } from "@/components/ItemRow";
import { SharedDoc } from "@/components/SharedDoc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openDoc } from "@/lib/doc";
import { openStore } from "@/lib/store";
import { onRemoteChanges, onSyncStatus, startSync } from "@/lib/sync";
import { cn } from "@/lib/utils";

const statusLabel: Record<SyncStatus, string> = {
  offline: "Offline",
  connecting: "Connecting…",
  syncing: "Syncing…",
  synced: "Synced",
};

export function App() {
  const [store, setStore] = useState<LocalStore>();
  const [sync, setSync] = useState<SyncClient>();
  const [status, setStatus] = useState<SyncStatus>("offline");
  const [items, setItems] = useState<Item[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [doc, setDoc] = useState<Y.Doc>();

  async function refresh(from: LocalStore) {
    setItems(await from.items());
    setWaiting((await from.outbox()).length);
  }

  useEffect(() => {
    const fail = (e: unknown) => setError(String(e));
    openStore()
      .then(async (opened) => {
        setStore(opened);
        await refresh(opened);
      })
      .catch(fail);
    openDoc().then(setDoc).catch(fail);
    startSync()
      .then((client) => {
        setSync(client);
        setStatus(client.status);
      })
      .catch(fail);
    // Acknowledgements empty the outbox and other devices' changes arrive:
    // read the store again either way.
    const reread = () => void openStore().then(refresh).catch(fail);
    const stopStatus = onSyncStatus((s) => {
      setStatus(s);
      reread();
    });
    const stopChanges = onRemoteChanges(reread);
    return () => {
      stopStatus();
      stopChanges();
    };
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    const text = title.trim();
    if (!store || !text) return;
    try {
      await store.create("item", { title: text, status: "todo" });
      sync?.changed();
      setTitle("");
      await refresh(store);
    } catch (e) {
      setError(String(e));
    }
  }

  async function save(id: string, fields: { title?: string; status?: ItemStatus }) {
    if (!store) return;
    try {
      await store.edit("item", id, fields);
      sync?.changed();
      await refresh(store);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-medium">Tiny Planner</h1>
        <div className="flex items-center gap-3 text-muted-foreground">
          <span className="flex items-center gap-1.5" aria-live="polite">
            <span
              className={cn(
                "size-2 rounded-full",
                status === "synced" ? "bg-[var(--success)]" : status === "offline" ? "bg-muted-foreground" : "bg-primary",
              )}
            />
            {statusLabel[status]}
          </span>
          <span>{waiting} waiting</span>
          <Button variant="outline" size="sm" disabled={!sync} onClick={() => (status === "offline" ? sync?.start() : sync?.stop())}>
            {status === "offline" ? "Go online" : "Go offline"}
          </Button>
        </div>
      </header>
      <form onSubmit={add} className="flex gap-2">
        <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New item" aria-label="New item" />
        <Button type="submit" disabled={!store}>
          Add
        </Button>
      </form>
      {error && <p className="text-destructive">{error}</p>}
      <ul className="flex flex-col divide-y divide-border rounded-lg border">
        {items.map((item) => (
          <ItemRow key={item.id} item={item} onSave={(fields) => save(item.id, fields)} />
        ))}
        {items.length === 0 && <li className="px-3 py-2 text-muted-foreground">No items yet</li>}
      </ul>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Notes</h2>
        {doc && <SharedDoc doc={doc} />}
      </section>
      {store && <p className="text-muted-foreground">Device {store.deviceId}</p>}
    </main>
  );
}
