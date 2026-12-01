import { describe, expect, test } from "bun:test";
import { assigneeChoices, assigneeLabel, assigneeOf, sharesTasks } from "./assignee";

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

describe("assigneeChoices", () => {
  const zoe = { id: "zoe", email: "zoe@example.com", name: "Zoe" };
  const ann = { id: "ann", email: "ann@example.com", name: null };
  const me = { id: "me", email: "me@example.com", name: "Andy" };
  test.each([
    ["you first, then the others by name", [zoe, me, ann], "me", ["me", "ann", "zoe"]],
    ["just the others, if you aren't known", [zoe, ann], "me", ["ann", "zoe"]],
    ["nobody to choose from", [], "me", []],
  ] as const)("%s", (_, members, meId, ids) => expect(assigneeChoices(members, meId).map((m) => m.id)).toEqual([...ids]));
});

describe("assigneeLabel", () => {
  const members = [
    { id: "me", email: "me@example.com", name: "Andy" },
    { id: "sam", email: "sam@example.com", name: "Sam" },
    { id: "jo", email: "jo@example.com", name: null },
  ];
  test.each([
    ["nobody is Anyone", null, "Anyone"],
    ["you are You", "me", "You"],
    ["someone else by name", "sam", "Sam"],
    ["someone with no name by the start of their email", "jo", "jo"],
    ["someone who has left is Anyone", "alex", "Anyone"],
  ] as const)("%s", (_, id, label) => expect(assigneeLabel(id, members, "me")).toBe(label));
});
