// What the main area shows.
export type View = { kind: "project"; id: string } | { kind: "no-project" } | { kind: "trash" } | { kind: "timeline" };

export const sameView = (a: View, b: View): boolean => a.kind === b.kind && (a.kind !== "project" || (b.kind === "project" && a.id === b.id));
