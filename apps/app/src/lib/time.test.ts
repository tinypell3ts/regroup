import { describe, expect, test } from "bun:test";
import { ago } from "./time";

describe("ago", () => {
  const now = Date.parse("2026-11-30T12:00:00.000Z");
  test.each([
    ["30 seconds ago", "2026-11-30T11:59:30.000Z", "just now"],
    ["5 minutes ago", "2026-11-30T11:55:00.000Z", "5m ago"],
    ["3 hours ago", "2026-11-30T09:00:00.000Z", "3h ago"],
    ["text that isn't a time", "soon", ""],
  ])("%s", (_, iso, expected) => {
    expect(ago(iso, now)).toBe(expected);
  });

  test("gives the date after a day", () => {
    expect(ago("2026-11-27T12:00:00.000Z", now)).toMatch(/27/);
  });
});
