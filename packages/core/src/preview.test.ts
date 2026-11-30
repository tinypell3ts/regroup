import { describe, expect, test } from "bun:test";
import * as Y from "yjs";
import { previewOf, wordsFrom } from "./preview";

// Builds a document the way TipTap stores one: blocks of text in the "body" fragment.
type Block = string | { list: string[] } | { bold: [string, string] } | { breakBetween: [string, string] };

function docOf(blocks: Block[]): Uint8Array {
  const doc = new Y.Doc();
  const body = doc.getXmlFragment("body");
  const paragraph = (...runs: (Y.XmlText | Y.XmlElement)[]) => {
    const p = new Y.XmlElement("paragraph");
    p.insert(0, runs);
    return p;
  };
  const text = (s: string, attributes?: Record<string, unknown>) => {
    const t = new Y.XmlText();
    t.insert(0, s, attributes);
    return t;
  };
  body.insert(
    0,
    blocks.map((block) => {
      if (typeof block === "string") return paragraph(text(block));
      if ("bold" in block) {
        const t = new Y.XmlText();
        t.insert(0, block.bold[0]);
        t.insert(block.bold[0].length, block.bold[1], { bold: {} });
        return paragraph(t);
      }
      if ("breakBetween" in block) return paragraph(text(block.breakBetween[0]), new Y.XmlElement("hardBreak"), text(block.breakBetween[1]));
      const list = new Y.XmlElement("bulletList");
      list.insert(
        0,
        block.list.map((entry) => {
          const li = new Y.XmlElement("listItem");
          li.insert(0, [paragraph(text(entry))]);
          return li;
        }),
      );
      return list;
    }),
  );
  return Y.encodeStateAsUpdate(doc);
}

describe("previewOf", () => {
  const cases: [string, Block[], string][] = [
    ["no words", [], ""],
    ["one paragraph", ["Lemon and elderflower"], "Lemon and elderflower"],
    ["a line per paragraph, skipping empty ones", ["Venue", "", "Barn or lake?"], "Venue\nBarn or lake?"],
    ["list items, each a line", ["Options:", { list: ["The barn", "Lakeside Hall"] }], "Options:\nThe barn\nLakeside Hall"],
    ["formatting dropped", [{ bold: ["Budget: ", "£12,000"] }], "Budget: £12,000"],
    ["a line break read as a space", [{ breakBetween: ["Call Sam", "after 5"] }], "Call Sam after 5"],
  ];
  test.each(cases)("%s", (_name, blocks, expected) => {
    expect(previewOf(docOf(blocks))).toBe(expected);
  });

  test("long words are cut short, with an ellipsis", () => {
    const preview = previewOf(docOf(["word ".repeat(200)]), 50);
    expect(preview.length).toBeLessThanOrEqual(51);
    expect(preview.endsWith("…")).toBe(true);
  });

  test("an empty saved state has no words", () => {
    expect(previewOf(new Uint8Array([0, 0]))).toBe("");
  });
});

describe("wordsFrom", () => {
  test.each([
    ["one line", "Lemon and elderflower", "Lemon and elderflower"],
    ["a paragraph per line, blank ones kept but not shown", "Venue\n\nBarn or lake?", "Venue\nBarn or lake?"],
  ])("%s", (_name, text, preview) => {
    expect(previewOf(wordsFrom(text))).toBe(preview);
  });
});
