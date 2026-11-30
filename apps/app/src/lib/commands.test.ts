import { describe, expect, test } from "bun:test";
import { beforeCommands, onCommand, runCommand } from "./commands";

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

  test("run what comes before, first, until it stops", () => {
    const calls: string[] = [];
    const stopBefore = beforeCommands((command) => calls.push(`before ${command}`));
    const stop = onCommand("show-notes", () => calls.push("notes"));
    runCommand("show-notes");
    stopBefore();
    runCommand("show-notes");
    stop();
    expect(calls).toEqual(["before show-notes", "notes", "notes"]);
  });
});
