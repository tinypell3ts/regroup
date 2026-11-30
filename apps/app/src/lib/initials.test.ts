import { expect, test } from "bun:test";
import { initialsOf } from "./initials";

test.each([
  ["lily@example.com", "L"],
  ["Lily Kitt", "LK"],
  ["  Andy  ", "A"],
  ["andy.kitt@example.com", "AK"],
  ["sam_jones-smith@example.com", "SJ"],
  ["2024.lily@example.com", "L"],
  ["élodie@example.com", "É"],
  ["123@example.com", "?"],
  ["", "?"],
])("%s is %s", (email, initials) => {
  expect(initialsOf(email)).toBe(initials);
});
