import { expect, test } from "bun:test";
import { markJustMade, takeJustMade } from "./just-made";

test("a note just made starts in its title once, and only once", () => {
  markJustMade("a");
  expect(takeJustMade("a")).toBe(true);
  expect(takeJustMade("a")).toBe(false);
});

test("a note not made here never does", () => {
  expect(takeJustMade("b")).toBe(false);
});
