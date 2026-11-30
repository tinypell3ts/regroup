import { expect, test } from "bun:test";
import { greetingAt } from "./greeting";

test.each([
  [0, "Good morning"],
  [6, "Good morning"],
  [11, "Good morning"],
  [12, "Good afternoon"],
  [17, "Good afternoon"],
  [18, "Good evening"],
  [23, "Good evening"],
])("at %i it's %s", (hour, greeting) => {
  expect(greetingAt(hour)).toBe(greeting);
});
