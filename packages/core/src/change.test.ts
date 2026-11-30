import { describe, expect, test } from "bun:test";
import { Change, MAX_FIELD_TEXT, SCHEMA_VERSION } from "./change";
import { encode } from "./hlc";

const valid = {
  id: Bun.randomUUIDv7(),
  spaceId: Bun.randomUUIDv7(),
  table: "item",
  rowId: Bun.randomUUIDv7(),
  field: "due_date",
  value: "2027-03-15",
  hlc: encode({ wall: 1_764_460_800_000, counter: 0, node: "device-a" }),
  userId: "user_1",
  schemaVersion: SCHEMA_VERSION,
};

describe("Change", () => {
  test("accepts a well-formed change", () => {
    expect(Change.safeParse(valid).success).toBe(true);
  });

  test.each([["text", "Paint hall"], ["a number", 2], ["a boolean", true], ["null", null]])(
    "accepts %s as a value",
    (_, value) => {
      expect(Change.safeParse({ ...valid, value }).success).toBe(true);
    },
  );

  test.each([
    ["text as long as allowed", "x".repeat(MAX_FIELD_TEXT), true],
    ["text one character longer", "x".repeat(MAX_FIELD_TEXT + 1), false],
  ])("%s → accepted %p", (_, value, accepted) => {
    expect(Change.safeParse({ ...valid, value }).success).toBe(accepted);
  });

  test.each([
    ["a list as the value", { value: ["a", "b"] }],
    ["an object as the value", { value: { a: 1 } }],
    ["a table name with capitals", { table: "Item" }],
    ["a field name with a dash", { field: "due-date" }],
    ["a row id that isn't a version 7 UUID", { rowId: crypto.randomUUID() }],
    ["a clock reading that isn't encoded", { hlc: "1764460800000" }],
    ["a missing user", { userId: "" }],
    ["schema version 0", { schemaVersion: 0 }],
    ["a fractional schema version", { schemaVersion: 1.5 }],
  ])("rejects %s", (_, override) => {
    expect(Change.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});
