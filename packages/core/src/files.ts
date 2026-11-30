// Files on notes: each is named by the SHA-256 hash of its content, as
// 64 lower-case hex characters, so the same file is stored once and a
// name never points at different content.

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** What a space may hold in all, so a few spaces stay inside R2's free 10 GB. */
export const MAX_SPACE_BYTES = 2 * 1024 * 1024 * 1024;

/**
 * Why a space can't take a file of `size` bytes when it already holds
 * `used`, or undefined if it can.
 */
export function wontStore(used: number, size: number): "too_big" | "space_full" | undefined {
  if (!Number.isInteger(size) || size < 0 || size > MAX_FILE_BYTES) return "too_big";
  if (used + size > MAX_SPACE_BYTES) return "space_full";
  return undefined;
}

/** Where a space's file is kept in R2: under its space, by its hash. */
export function fileKey(spaceId: string, hash: string): string {
  return `spaces/${spaceId}/files/${hash}`;
}

/** Whether text is a file's name: a SHA-256 hash in lower-case hex. */
export function isFileHash(text: string): boolean {
  return /^[0-9a-f]{64}$/.test(text);
}
