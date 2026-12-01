import type { Project } from "@regroup/core";

/** What a project is called: its title, or "Untitled project" when it has none (or isn't found). */
export function projectName(project: Pick<Project, "title"> | undefined): string {
  return project?.title || "Untitled project";
}
