import { useEffect, useState } from "react";
import type * as Y from "yjs";
import { ItemList } from "@/components/ItemList";
import { SharedDoc } from "@/components/SharedDoc";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { openDoc } from "@/lib/doc";

// Items that belong to no project (the spike's, for one), and the shared notes.
export function NoProjectView() {
  const [doc, setDoc] = useState<Y.Doc>();
  useEffect(() => {
    openDoc()
      .then(setDoc)
      .catch((e: unknown) => console.error("document:", e));
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2 border-b px-4 py-2">
        <SidebarTrigger />
        <h1 className="px-1.5 py-1 text-base font-medium">No project</h1>
      </header>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4">
        <ItemList projectId={null} />
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Notes</h2>
          {doc && <SharedDoc doc={doc} />}
        </section>
      </div>
    </div>
  );
}
