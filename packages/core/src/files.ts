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

/** How big a photo's preview is on its longer side, in pixels: sharp on a card, small to fetch. */
export const PREVIEW_PIXELS = 480;

/**
 * A preview's size for a photo of `width` by `height`: the same shape,
 * no longer than `PREVIEW_PIXELS` on either side, never larger than the
 * photo, and at least a pixel each way.
 */
export function previewSize(width: number, height: number, longest = PREVIEW_PIXELS): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Whether a file's type is a photo the device can make a preview of. */
export function isPhoto(mime: string): boolean {
  return /^image\/(jpeg|png|webp|gif|heic|heif|avif|bmp)$/.test(mime);
}

/** How long the Bin keeps what's deleted, and its files with it. */
export const KEEP_DELETED_MS = 30 * 24 * 60 * 60 * 1000;

/** A file on a note, as a space knows it: when it, or its note, was deleted, if they were (ISO times). */
export type FileUse = Readonly<{ fileHash: string | null; previewHash: string | null; deletedAt: string | null; noteDeletedAt: string | null }>;

/**
 * The files a space still wants: those on notes that aren't deleted, and
 * those deleted (taken off a note, or on a note in the Bin) less than
 * `KEEP_DELETED_MS` ago, which could still come back. A photo's preview
 * goes with its photo.
 */
export function wantedFiles(uses: readonly FileUse[], now: number): Set<string> {
  const wanted = new Set<string>();
  const recent = (at: string | null) => at === null || now - Date.parse(at) < KEEP_DELETED_MS;
  for (const use of uses) {
    if (!recent(use.deletedAt) || !recent(use.noteDeletedAt)) continue;
    for (const hash of [use.fileHash, use.previewHash]) if (hash !== null && isFileHash(hash)) wanted.add(hash);
  }
  return wanted;
}

/**
 * Which of a space's stored files can be cleared: not wanted, and stored
 * long enough ago that a note it's on can't still be on its way.
 */
export function filesToClear(stored: readonly { hash: string; storedAt: number }[], wanted: ReadonlySet<string>, now: number): string[] {
  return stored.filter((file) => !wanted.has(file.hash) && now - file.storedAt >= KEEP_DELETED_MS).map((file) => file.hash);
}

/** Where a space's file is kept in R2: under its space, by its hash. */
export function fileKey(spaceId: string, hash: string): string {
  return `spaces/${spaceId}/files/${hash}`;
}

/** Whether text is a file's name: a SHA-256 hash in lower-case hex. */
export function isFileHash(text: string): boolean {
  return /^[0-9a-f]{64}$/.test(text);
}
