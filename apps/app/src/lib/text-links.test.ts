import { expect, test } from "bun:test";
import { piecesOf } from "./text-links";

test.each([
  ["no links", "Shall we book the barn?", [{ text: "Shall we book the barn?" }]],
  [
    "a link in the middle, its full stop left as text",
    "Look at https://example.com/barn. Lovely.",
    [{ text: "Look at " }, { url: "https://example.com/barn", text: "https://example.com/barn" }, { text: ". Lovely." }],
  ],
  ["a link alone", "https://example.com/", [{ url: "https://example.com/", text: "https://example.com/" }]],
  [
    "two links",
    "https://a.example.com and https://b.example.com",
    [
      { url: "https://a.example.com/", text: "https://a.example.com" },
      { text: " and " },
      { url: "https://b.example.com/", text: "https://b.example.com" },
    ],
  ],
  ["something that only looks like one", "see http://localhost", [{ text: "see http://localhost" }]],
])("%s", (_name, words, expected) => {
  expect(piecesOf(words)).toEqual(expected);
});
