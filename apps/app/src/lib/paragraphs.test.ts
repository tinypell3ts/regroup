import { describe, expect, test } from "bun:test";
import * as Y from "yjs";
import { addParagraphs } from "./paragraphs";

describe("addParagraphs", () => {
  const cases: [string, string, string][] = [
    ["nothing typed adds nothing", "", ""],
    ["only blank lines add nothing", "\n  \n", ""],
    ["a line is a paragraph", "Buy seeds", "<paragraph>Buy seeds</paragraph>"],
    ["each line is its own", "Carrots\nLeeks", "<paragraph>Carrots</paragraph><paragraph>Leeks</paragraph>"],
    ["a blank line between stays", "Carrots\n\nLeeks", "<paragraph>Carrots</paragraph><paragraph></paragraph><paragraph>Leeks</paragraph>"],
    ["blank lines at the ends go", "\nCarrots\n\n", "<paragraph>Carrots</paragraph>"],
    ["Windows line ends too", "Carrots\r\nLeeks", "<paragraph>Carrots</paragraph><paragraph>Leeks</paragraph>"],
  ];
  test.each(cases)("%s", (_name, text, expected) => {
    const doc = new Y.Doc();
    addParagraphs(doc, text);
    expect(doc.getXmlFragment("body").toString()).toBe(expected);
  });

  test("goes after what's there", () => {
    const doc = new Y.Doc();
    addParagraphs(doc, "First");
    addParagraphs(doc, "Second");
    expect(doc.getXmlFragment("body").toString()).toBe("<paragraph>First</paragraph><paragraph>Second</paragraph>");
  });
});
