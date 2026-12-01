import * as Y from "yjs";

/**
 * Adds typed words to the end of a note's or task's document, a paragraph
 * per line, as the editor would have them. Blank lines at either end are
 * left off; nothing typed adds nothing.
 */
export function addParagraphs(doc: Y.Doc, text: string): void {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length > 0 && lines[0]?.trim() === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1]?.trim() === "") lines.pop();
  if (lines.length === 0) return;
  const body = doc.getXmlFragment("body");
  doc.transact(() => {
    body.insert(
      body.length,
      lines.map((line) => {
        const paragraph = new Y.XmlElement("paragraph");
        if (line !== "") paragraph.insert(0, [new Y.XmlText(line)]);
        return paragraph;
      }),
    );
  });
}
