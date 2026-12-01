import type { Project } from "@regroup/core";

// The project last added to on this device, so the next task or note
// starts there. A per-device convenience: without storage it isn't
// remembered.

const KEY = "regroup.add-task.project";

export function rememberProject(id: string | null): void {
  try {
    if (id) localStorage.setItem(KEY, id);
  } catch {
    // Not remembered.
  }
}

/** The project to start on: the one last used if it's still there, else the first. */
export function lastProject(projects: readonly Project[]): string | null {
  let last: string | null = null;
  try {
    last = localStorage.getItem(KEY);
  } catch {
    // Nothing remembered.
  }
  return startingProject(projects, last);
}

export function startingProject(projects: readonly Project[], last: string | null): string | null {
  return projects.find((p) => p.id === last)?.id ?? projects[0]?.id ?? null;
}
