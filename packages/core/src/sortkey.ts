// Fractional sort keys: the order you choose for projects and items.
// A key is a base-62 fraction written as text, so keys sort as plain
// text (in JavaScript and in SQLite) and there's always a key between any
// two. Moving a row is one change to its key, never a renumbering.

// In ASCII order, so text comparison is numeric comparison.
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const VALID = /^[0-9A-Za-z]*[1-9A-Za-z]$/;

export function isSortKey(key: string): boolean {
  return VALID.test(key);
}

const digit = (char: string | undefined): number => (char === undefined ? 0 : DIGITS.indexOf(char));

// The fraction halfway (roughly) between a and b, where "" is 0 and null
// is 1. After Greenspan's "Implementing Fractional Indexing": keys never
// end in 0, so there's always room before any key.
function midpoint(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? "0") === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const low = digit(a[0]);
  const high = b === null ? DIGITS.length : digit(b[0]);
  if (high - low > 1) return DIGITS[Math.round((low + high) / 2)] ?? "";
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return (DIGITS[low] ?? "") + midpoint(a.slice(1), null);
}

/** A key that sorts after `a` and before `b`. Null means the start or the end of the list. */
export function keyBetween(a: string | null, b: string | null): string {
  for (const key of [a, b]) {
    if (key !== null && !isSortKey(key)) throw new RangeError(`not a sort key: ${JSON.stringify(key)}`);
  }
  if (a !== null && b !== null && a >= b) throw new RangeError(`${a} isn't before ${b}`);
  return midpoint(a ?? "", b);
}

export type Sortable = Readonly<{ id: string; sortKey: string | null }>;

/**
 * The order rows show in: by key, then by id. Two devices can give two
 * rows the same key while offline; the id still puts them in the same
 * order everywhere. Rows without a key (made before keys existed) go last.
 */
export function compareBySortKey(a: Sortable, b: Sortable): number {
  if (a.sortKey !== b.sortKey) {
    if (a.sortKey === null) return 1;
    if (b.sortKey === null) return -1;
    return a.sortKey < b.sortKey ? -1 : 1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export type Placement = Readonly<{
  /** The key for the row being placed. */
  key: string;
  /** Other rows that need a new key to make room, in order. */
  rekey: readonly Readonly<{ id: string; key: string }>[];
}>;

/**
 * The key that puts a row at `index` among `rows` (in display order,
 * without the row being placed). Usually that's one key between its
 * neighbours. If the neighbours share a key, or rows have none, those
 * rows get new keys too, so the row lands exactly where it was put.
 */
export function placeAt(rows: readonly Sortable[], index: number): Placement {
  if (!Number.isInteger(index) || index < 0 || index > rows.length) throw new RangeError(`no position ${index} in ${rows.length} rows`);
  const keys = rows.map((row) => row.sortKey);
  const rekey: { id: string; key: string }[] = [];

  // Rows without a key are last: give them keys, in order, after the last one.
  let previous: string | null = null;
  rows.forEach((row, i) => {
    let key = keys[i] ?? null;
    if (key === null) {
      key = keyBetween(previous, null);
      keys[i] = key;
      rekey.push({ id: row.id, key });
    }
    previous = key;
  });

  const before = index > 0 ? (keys[index - 1] ?? null) : null;
  const after = index < rows.length ? (keys[index] ?? null) : null;
  if (before === null || after === null || before !== after) {
    return { key: keyBetween(before, after), rekey };
  }

  // The neighbours share a key: the placed row goes just after `before`,
  // and the tied rows after it get keys between it and the next key up.
  let end = index;
  while (end < rows.length && keys[end] === before) end++;
  const ceiling = end < rows.length ? (keys[end] ?? null) : null;
  const key = keyBetween(before, ceiling);
  let last = key;
  for (let i = index; i < end; i++) {
    const row = rows[i];
    if (!row) continue;
    last = keyBetween(last, ceiling);
    const existing = rekey.findIndex((r) => r.id === row.id);
    if (existing >= 0) rekey.splice(existing, 1);
    rekey.push({ id: row.id, key: last });
  }
  return { key, rekey };
}

/**
 * The keys that move row `id` to position `toIndex` among `rows` (in
 * display order, including the row being moved): where it ends up.
 */
export function moveTo(rows: readonly Sortable[], id: string, toIndex: number): Placement {
  const others = rows.filter((row) => row.id !== id);
  if (others.length === rows.length) throw new RangeError(`no row ${id}`);
  return placeAt(others, toIndex);
}
