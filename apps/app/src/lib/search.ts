// What the command menu keeps for what's typed: whatever has every typed
// word somewhere in it, rather than its letters scattered about, so "hair"
// finds Haircut and not "How do Auctions work". The ids added to keep
// values apart aren't searched. Text that starts with what's typed comes
// first, then text with a word that does, then the rest.
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export function searchScore(value: string, search: string): number {
  const words = search.toLowerCase().split(/\s+/).filter((w) => w !== "");
  if (words.length === 0) return 1;
  const text = value.replace(ID, "").toLowerCase().trim();
  if (!words.every((w) => text.includes(w))) return 0;
  if (text.startsWith(words[0] ?? "")) return 1;
  return words.every((w) => text.split(/\W+/).some((part) => part.startsWith(w))) ? 0.75 : 0.5;
}
