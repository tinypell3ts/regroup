import { describe, expect, test } from "bun:test";
import { assigneeOf, sharesTasks } from "./assignee";

const you = { id: "you" };
const sam = { id: "sam" };

describe("sharesTasks", () => {
  test.each([
    ["no one known yet", [], false],
    ["just you", [you], false],
    ["you and Sam", [you, sam], true],
    ["three of you", [you, sam, { id: "alex" }], true],
  ] as const)("%s: %p", (_, members, shows) => expect(sharesTasks(members)).toBe(shows));
});

describe("assigneeOf", () => {
  test.each([
    ["nobody", null, [you, sam], null],
    ["someone in the space", "sam", [you, sam], "sam"],
    ["you", "you", [you, sam], "you"],
    ["someone who has left reads as nobody", "alex", [you, sam], null],
    ["anyone, before the members are known", "sam", [], null],
  ] as const)("%s", (_, assigneeId, members, who) => expect(assigneeOf({ assigneeId }, members)).toBe(who));
});
