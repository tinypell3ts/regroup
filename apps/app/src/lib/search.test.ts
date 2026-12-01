import { describe, expect, test } from "bun:test";
import { searchScore } from "./search";

describe("searchScore", () => {
  const id = "01a22d50-7f9b-7f1c-9e94-5885317e0c1a";
  test.each([
    ["anything, before anything's typed", "Haircut", "", 1],
    ["text that starts with it first", `Haircut Life Admin ${id}`, "hair", 1],
    ["not letters scattered about", `How do Auctions work The Farm ${id}`, "hair", 0],
    ["a word that starts with it next", `Book a haircut Life Admin ${id}`, "hair", 0.75],
    ["then the middle of a word", `Chair repair Home ${id}`, "hair", 0.5],
    ["every word typed, in any order", `Packing for weekend Life Admin ${id}`, "weekend pack", 0.75],
    ["not just some of them", `Packing for weekend Life Admin ${id}`, "weekend shoes", 0],
    ["whatever the case", "New task", "NEW", 1],
    ["not the id", `Sell shirts Life Admin ${id}`, "7f9b", 0],
  ])("%s", (_name, value, search, expected) => {
    expect(searchScore(value, search)).toBe(expected);
  });
});
