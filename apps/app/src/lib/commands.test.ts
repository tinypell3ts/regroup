import { describe, expect, test } from "bun:test";
import { onCommand, runCommand } from "./commands";

describe("commands", () => {
  test("reach every handler until it stops", () => {
    const calls: string[] = [];
    const stopA = onCommand("new-item", () => calls.push("a"));
    onCommand("new-item", () => calls.push("b"));
    runCommand("new-item");
    stopA();
    runCommand("new-item");
    runCommand("new-project");
    expect(calls).toEqual(["a", "b", "b"]);
  });
});
