// What the main area shows.
export type View = { kind: "me" } | { kind: "project"; id: string } | { kind: "no-project" } | { kind: "trash" } | { kind: "timeline" };

// A task or note open over the main area.
export type Opened = { kind: "item"; id: string } | { kind: "note"; id: string };

const same = (a: Opened, b: Opened): boolean => a.kind === b.kind && a.id === b.id;

/**
 * The trail of tasks and notes opened one from another, latest last, so
 * Back and Escape step back through them to the page they started from.
 * Opening one already on the trail goes back to it, so it never loops.
 */
export function openOn(trail: readonly Opened[], next: Opened): readonly Opened[] {
  const at = trail.findIndex((o) => same(o, next));
  return at >= 0 ? trail.slice(0, at + 1) : [...trail, next];
}

export const sameView = (a: View, b: View): boolean => a.kind === b.kind && (a.kind !== "project" || (b.kind === "project" && a.id === b.id));
