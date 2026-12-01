import Collaboration from "@tiptap/extension-collaboration";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type * as Y from "yjs";
import { cn } from "@/lib/utils";

type Props = {
  doc: Y.Doc;
  /** What the words are, for screen readers: "Description". */
  label: string;
  /** Shown while there are no words yet. */
  placeholder: string;
  className?: string;
};

// A TipTap editor on a Yjs document: edits from every device merge, and
// undo only undoes your own (Collaboration brings its own undo, so
// StarterKit's is off).
export function SharedDocEditor({ doc, label, placeholder, className }: Props) {
  const editor = useEditor(
    {
      extensions: [StarterKit.configure({ undoRedo: false }), Collaboration.configure({ document: doc, field: "body" }), Placeholder.configure({ placeholder })],
      editorProps: { attributes: { class: cn("tiptap outline-none", className), "aria-label": label } },
    },
    [doc],
  );
  return <EditorContent editor={editor} />;
}
