import { describe, expect, test } from "bun:test";
import type { Project } from "@regroup/core";
import { startingProject } from "./last-project";

const project = (id: string): Project => ({ id, title: id, kind: "project", status: "planned", sortKey: id, startDate: null, targetDate: null, imageHash: null, imagePreviewHash: null });

describe("startingProject", () => {
  const cases: [string, string[], string | null, string | null][] = [
    ["the one last used", ["a", "b"], "b", "b"],
    ["the first, if none was", ["a", "b"], null, "a"],
    ["the first, if the last one's gone", ["a", "b"], "c", "a"],
    ["none, with no projects", [], "a", null],
  ];
  test.each(cases)("%s", (_name, ids, last, expected) => {
    expect(startingProject(ids.map(project), last)).toBe(expected);
  });
});
