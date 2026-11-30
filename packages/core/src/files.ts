// Files on notes: each is named by the SHA-256 hash of its content, as
// 64 lower-case hex characters, so the same file is stored once and a
// name never points at different content.

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Whether text is a file's name: a SHA-256 hash in lower-case hex. */
export function isFileHash(text: string): boolean {
  return /^[0-9a-f]{64}$/.test(text);
}
