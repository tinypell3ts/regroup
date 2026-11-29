import type { Change, FieldValue } from "./change";

// Merging is per field: each field keeps the value from the change with
// the latest clock reading. Changes can arrive in any order, more than
// once, or late, and every device still ends up with the same row.

export type FieldVersion = Readonly<{ value: FieldValue; hlc: string }>;

// A row as its fields' latest versions. The app and the server keep the
// same thing in SQLite; this is the rule they both follow.
export type RowVersions = Readonly<Record<string, FieldVersion>>;

/**
 * Whether a change stamped `incoming` replaces a field last set at
 * `current` (both encoded readings). Encoded readings sort as text in
 * clock order, so comparing the text compares the clocks. A reading equal
 * to the current one is the same change arriving again, so it doesn't win.
 */
export function wins(incoming: string, current: string | undefined): boolean {
  return current === undefined || incoming > current;
}

/** The row after a change, and whether the change took effect. */
export function applyChange(
  row: RowVersions,
  change: Pick<Change, "field" | "value" | "hlc">,
): { row: RowVersions; applied: boolean } {
  if (!wins(change.hlc, row[change.field]?.hlc)) return { row, applied: false };
  return { row: { ...row, [change.field]: { value: change.value, hlc: change.hlc } }, applied: true };
}

/** The row after a batch of changes, applied in the order given. */
export function applyChanges(
  row: RowVersions,
  changes: readonly Pick<Change, "field" | "value" | "hlc">[],
): RowVersions {
  return changes.reduce((current, change) => applyChange(current, change).row, row);
}

/** Just the values of a row's fields. */
export function valuesOf(row: RowVersions): Record<string, FieldValue> {
  return Object.fromEntries(Object.entries(row).map(([field, version]) => [field, version.value]));
}
