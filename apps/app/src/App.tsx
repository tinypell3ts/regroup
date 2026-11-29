import type { Item, LocalStore } from "@tiny-planner/core";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openStore } from "@/lib/store";

export function App() {
  const [store, setStore] = useState<LocalStore>();
  const [items, setItems] = useState<Item[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();

  async function refresh(from: LocalStore) {
    setItems(await from.items());
    setWaiting((await from.outbox()).length);
  }

  useEffect(() => {
    openStore()
      .then(async (opened) => {
        setStore(opened);
        await refresh(opened);
      })
      .catch((e: unknown) => setError(String(e)));
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    const text = title.trim();
    if (!store || !text) return;
    try {
      await store.create("item", { title: text, status: "todo" });
      setTitle("");
      await refresh(store);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-lg font-medium">Tiny Planner</h1>
        <span className="text-muted-foreground">{waiting} waiting to send</span>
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
          <li key={item.id} className="flex items-center justify-between px-3 py-2">
            <span>{item.title}</span>
            <span className="text-muted-foreground">{item.status}</span>
          </li>
        ))}
        {items.length === 0 && <li className="px-3 py-2 text-muted-foreground">No items yet</li>}
      </ul>
      {store && <p className="text-muted-foreground">Device {store.deviceId}</p>}
    </main>
  );
}
