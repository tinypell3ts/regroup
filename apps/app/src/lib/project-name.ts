import type { Project } from "@regroup/core";

/** What an area or project is called: its title, or "Untitled area" or "Untitled project" when it has none (or isn't found). */
export function projectName(project: Pick<Project, "title" | "kind"> | undefined): string {
  return project?.title || (project?.kind === "area" ? "Untitled area" : "Untitled project");
}

/** What turning an area or project into the other is called, for menus and Search. */
export function turnIntoLabel(project: Pick<Project, "kind">): string {
  return project.kind === "area" ? "Turn into a project" : "Turn into an area";
}
