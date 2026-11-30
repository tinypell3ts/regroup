import * as Y from "yjs";

// The start of a note's words, as plain text for its card: one line per
// paragraph, heading or list item, without their formatting. Pure, so a
// card can be drawn from what's saved without opening an editor.

/** The plain text of a saved document's words, cut to about `max` characters. */
export function previewOf(state: Uint8Array, max = 280): string {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);
  const lines: string[] = [];
  let length = 0;
  const walk = (node: Y.XmlElement | Y.XmlFragment): void => {
    for (const child of node.toArray()) {
      if (length >= max) return;
      if (!(child instanceof Y.XmlElement)) continue;
      if (child.toArray().some((c) => c instanceof Y.XmlText)) {
        const line = lineOf(child).trim();
        if (line) {
          lines.push(line);
          length += line.length + 1;
        }
      } else {
        walk(child);
      }
    }
  };
  walk(doc.getXmlFragment("body"));
  const text = lines.join("\n");
  doc.destroy();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

// A paragraph's text: its runs of text, with a line break read as a space.
function lineOf(block: Y.XmlElement): string {
  return block
    .toArray()
    .map((c) => (c instanceof Y.XmlText ? c.toDelta().map((d: { insert?: unknown }) => (typeof d.insert === "string" ? d.insert : "")).join("") : " "))
    .join("");
}

/** A document holding plain text as a note's words: a paragraph per line. */
export function wordsFrom(text: string): Uint8Array {
  const doc = new Y.Doc();
  const paragraphs = text.split(/\r?\n/).map((line) => {
    const paragraph = new Y.XmlElement("paragraph");
    if (line !== "") {
      const run = new Y.XmlText();
      run.insert(0, line);
      paragraph.insert(0, [run]);
    }
    return paragraph;
  });
  doc.getXmlFragment("body").insert(0, paragraphs);
  const update = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return update;
}
