import { useEffect, useState } from "react";
import type * as Y from "yjs";
import { ItemList } from "@/components/ItemList";
import { SharedDoc } from "@/components/SharedDoc";
import { TopBar } from "@/components/TopBar";
import { openDoc } from "@/lib/doc";

// Items that belong to no project (the spike's, for one), and the shared notes.
export function NoProjectView({ openId, onOpen }: { openId: string | undefined; onOpen: (id: string) => void }) {
  const [doc, setDoc] = useState<Y.Doc>();
  useEffect(() => {
    openDoc()
      .then(setDoc)
      .catch((e: unknown) => console.error("document:", e));
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <TopBar>
        <h1 data-tauri-drag-region className="flex-1 self-stretch content-center px-1.5 font-medium">
          No project
        </h1>
      </TopBar>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4">
        <ItemList projectId={null} openId={openId} onOpen={onOpen} />
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Notes</h2>
          {doc && <SharedDoc doc={doc} />}
        </section>
      </div>
    </div>
  );
}
