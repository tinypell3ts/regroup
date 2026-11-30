import { useEffect, useState } from "react";
import * as Y from "yjs";
import { currentSpaceId, openStore, storeChanged } from "./store";
import { startSync } from "./sync";

// A note's words and a task's description are each a Yjs document named
// by the note's or task's id. Each is opened once: loaded from the
// device's SQLite, every edit (yours or another device's) merged into
// what's saved so it opens offline, and attached to the sync client.
// Once open it stays open, and in step, until the app closes.

const opened = new Map<string, Promise<Y.Doc>>();

export function openDoc(docId: string): Promise<Y.Doc> {
  const spaceId = currentSpaceId();
  if (!spaceId) return Promise.reject(new Error("no space is open yet"));
  const key = `${spaceId}/${docId}`;
  let doc = opened.get(key);
  if (!doc) {
    doc = (async () => {
      const store = await openStore(spaceId);
      const doc = new Y.Doc();
      const saved = await store.loadDoc(docId);
      if (saved) Y.applyUpdate(doc, saved);
      // Saved, a note's card is drawn again with the start of its words.
      doc.on("update", (update: Uint8Array) => {
        store
          .mergeDoc(docId, update)
          .then(storeChanged)
          .catch((e: unknown) => console.error("saving the document:", e));
      });
      // Without sync (working offline, say) the document still works on this device.
      startSync()
        .then((sync) => sync.attachDoc(docId, doc))
        .catch((e: unknown) => console.error("document sync:", e));
      return doc;
    })();
    opened.set(key, doc);
  }
  return doc;
}

/** The document for a note or task, once it's open. */
export function useDoc(docId: string): Y.Doc | undefined {
  const [doc, setDoc] = useState<{ docId: string; doc: Y.Doc }>();
  useEffect(() => {
    let live = true;
    openDoc(docId)
      .then((doc) => live && setDoc({ docId, doc }))
      .catch((e: unknown) => console.error("document:", e));
    return () => {
      live = false;
    };
  }, [docId]);
  // Never the last task's document while the next one opens.
  return doc?.docId === docId ? doc.doc : undefined;
}
