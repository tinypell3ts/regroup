// Notes made on this device and not opened yet. Only the first opening of
// a note just made starts in its title, with the keyboard up; opening an
// empty note made earlier, or on another device, just shows it.
const made = new Set<string>();

export function markJustMade(id: string): void {
  made.add(id);
}

/** Whether the note was just made here, which it's no longer once asked. */
export function takeJustMade(id: string): boolean {
  return made.delete(id);
}
