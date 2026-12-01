import { describe, expect, test } from "bun:test";
import { projectName } from "./project-name";

describe("projectName", () => {
  const cases: [string, { title: string | null } | undefined, string][] = [
    ["its title", { title: "Garden" }, "Garden"],
    ["Untitled project, with no title", { title: null }, "Untitled project"],
    ["Untitled project, with an empty one", { title: "" }, "Untitled project"],
    ["Untitled project, when it isn't found", undefined, "Untitled project"],
  ];
  test.each(cases)("%s", (_, project, name) => expect(projectName(project)).toBe(name));
});
