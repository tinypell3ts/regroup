import { useEffect, useState } from "react";
import type * as Y from "yjs";
import { ItemList } from "@/components/ItemList";
import { SharedDoc } from "@/components/SharedDoc";
import { SyncStatus } from "@/components/SyncStatus";
import { openDoc } from "@/lib/doc";

export function App() {
  const [doc, setDoc] = useState<Y.Doc>();
  useEffect(() => {
    openDoc()
      .then(setDoc)
      .catch((e: unknown) => console.error("document:", e));
  }, []);

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-medium">Tiny Planner</h1>
        <SyncStatus />
      </header>
      <ItemList projectId={null} />
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Notes</h2>
        {doc && <SharedDoc doc={doc} />}
      </section>
    </main>
  );
}
