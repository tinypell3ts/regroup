import type { Project, ProjectKind } from "@regroup/core";
import { change } from "./change";

/**
 * Turns an area into a project, or a project into an area. What an area
 * doesn't use (status, dates, links) stays stored, so it comes back.
 */
export function turnInto(project: Pick<Project, "id" | "kind">): Promise<unknown> {
  const kind: ProjectKind = project.kind === "area" ? "project" : "area";
  return change((store) => store.edit("project", project.id, { kind }));
}
