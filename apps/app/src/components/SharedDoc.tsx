import Collaboration from "@tiptap/extension-collaboration";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type * as Y from "yjs";

// A TipTap editor on a Yjs document: edits from every device merge, and
// undo only undoes your own (Collaboration brings its own undo, so
// StarterKit's is off).
export function SharedDoc({ doc }: { doc: Y.Doc }) {
  const editor = useEditor(
    {
      extensions: [StarterKit.configure({ undoRedo: false }), Collaboration.configure({ document: doc, field: "body" })],
      editorProps: { attributes: { class: "tiptap min-h-40 px-3 py-2 outline-none", "aria-label": "Notes" } },
    },
    [doc],
  );
  return <EditorContent editor={editor} className="rounded-lg border focus-within:border-ring" />;
}
