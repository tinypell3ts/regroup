import type { Project } from "@regroup/core";

/** What an area or project is called: its title, or "Untitled area" or "Untitled project" when it has none (or isn't found). */
export function projectName(project: Pick<Project, "title" | "kind"> | undefined): string {
  return project?.title || (project?.kind === "area" ? "Untitled area" : "Untitled project");
}
