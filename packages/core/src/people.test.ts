import { describe, expect, test } from "bun:test";
import { MAX_NAME, Profile, nameOf, photoKey } from "./people";

describe("names", () => {
  test.each<[string, unknown, string | null | undefined]>([
    ["keeps a name, trimmed", { name: "  Lily " }, "Lily"],
    ["makes an empty name none", { name: "   " }, null],
    ["takes none", { name: null }, null],
    ["refuses a name that's too long", { name: "x".repeat(MAX_NAME + 1) }, undefined],
    ["refuses something that isn't a name", { name: 4 }, undefined],
  ])("%s", (_, body, name) => {
    const parsed = Profile.safeParse(body);
    expect(parsed.success ? parsed.data.name : undefined).toBe(name as string | null);
  });

  test.each<[string, { email: string; name?: string | null }, string]>([
    ["by name", { email: "lily@example.com", name: "Lily" }, "Lily"],
    ["by the start of the email without one", { email: "lily@example.com", name: null }, "lily"],
    ["by the start of the email when unknown", { email: "andy.kitt@example.com" }, "andy.kitt"],
  ])("someone is called %s", (_, member, called) => {
    expect(nameOf(member)).toBe(called);
  });

  test("photos are kept apart from any space's files", () => {
    expect(photoKey("ab".repeat(32))).toBe(`people/${"ab".repeat(32)}`);
  });
});
