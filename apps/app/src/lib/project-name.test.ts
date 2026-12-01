import { describe, expect, test } from "bun:test";
import { projectName } from "./project-name";

describe("projectName", () => {
  const cases: [string, { title: string | null; kind: "area" | "project" } | undefined, string][] = [
    ["its title", { title: "Garden", kind: "project" }, "Garden"],
    ["an area's title", { title: "Kids", kind: "area" }, "Kids"],
    ["Untitled project, with no title", { title: null, kind: "project" }, "Untitled project"],
    ["Untitled project, with an empty one", { title: "", kind: "project" }, "Untitled project"],
    ["Untitled area, for an area with none", { title: null, kind: "area" }, "Untitled area"],
    ["Untitled project, when it isn't found", undefined, "Untitled project"],
  ];
  test.each(cases)("%s", (_, project, name) => expect(projectName(project)).toBe(name));
});
