import { describe, expect, test } from "bun:test";
import { hostOf, noteName } from "./note-names";

describe("noteName", () => {
  const cases: [string, { title: string | null; linkTitle: string | null; linkUrl: string | null }, string | null][] = [
    ["its title first", { title: "Cake", linkTitle: "Bakery", linkUrl: "https://bakery.example.com/" }, "Cake"],
    ["else its page's title", { title: null, linkTitle: "The Old Barn", linkUrl: "https://example.com/barn" }, "The Old Barn"],
    ["else its address", { title: "", linkTitle: null, linkUrl: "https://www.example.com/venues/barn/" }, "example.com/venues/barn"],
    ["else nothing", { title: null, linkTitle: null, linkUrl: null }, null],
  ];
  test.each(cases)("%s", (_name, note, expected) => {
    expect(noteName(note)).toBe(expected);
  });
});

describe("hostOf", () => {
  test.each([
    ["https://www.example.com/a/b", "example.com"],
    ["https://shop.example.co.uk/", "shop.example.co.uk"],
    ["not a link", "not a link"],
  ])("%s is %s", (url, expected) => {
    expect(hostOf(url)).toBe(expected);
  });
});
