import { expect, test } from "bun:test";
import { openOn, type Opened } from "./view";

const task: Opened = { kind: "item", id: "t" };
const step: Opened = { kind: "item", id: "s" };
const note: Opened = { kind: "note", id: "t" };

test.each<[string, Opened[], Opened, Opened[]]>([
  ["opens the first", [], task, [task]],
  ["opens one from another", [task], note, [task, note]],
  ["tells a task from a note with the same id", [task], note, [task, note]],
  ["goes back to one already open", [task, step, note], step, [task, step]],
  ["stays on the one open", [task, note], note, [task, note]],
])("%s", (_, trail, next, expected) => {
  expect(openOn(trail, next)).toEqual(expected);
});
