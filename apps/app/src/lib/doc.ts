import * as Y from "yjs";
import { openStore } from "./store";
import { startSync } from "./sync";

// Until projects and items have their own documents, every device shares
// one development document.
const DEV_DOC_ID = "dev-notes";

let opening: Promise<Y.Doc> | undefined;

// Opens the shared document once: loaded from the device's SQLite, saved
// back after every edit (yours or another device's) so it opens offline,
// and attached to the sync client.
export function openDoc(): Promise<Y.Doc> {
  opening ??= (async () => {
    const store = await openStore();
    const doc = new Y.Doc();
    const saved = await store.loadDoc(DEV_DOC_ID);
    if (saved) Y.applyUpdate(doc, saved);

    // Several edits in one moment are saved once.
    let saving = false;
    doc.on("update", () => {
      if (saving) return;
      saving = true;
      queueMicrotask(() => {
        saving = false;
        store.saveDoc(DEV_DOC_ID, Y.encodeStateAsUpdate(doc)).catch((e: unknown) => console.error("saving the document:", e));
      });
    });

    // Without sync (no token, say) the document still works on this device.
    startSync()
      .then((sync) => sync.attachDoc(DEV_DOC_ID, doc))
      .catch((e: unknown) => console.error("document sync:", e));
    return doc;
  })();
  return opening;
}
