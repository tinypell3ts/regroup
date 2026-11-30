// A person's initials, for the circle that stands for them, from their
// name or the start of their email: "Lily Kitt" is LK, "lily@…" is L,
// "andy.kitt@…" is AK.
export function initialsOf(nameOrEmail: string): string {
  const name = nameOrEmail.split("@")[0] ?? "";
  const parts = name.split(/[\s._+-]+/).filter((part) => /\p{L}/u.test(part));
  const letters = parts.slice(0, 2).map((part) => [...part].find((char) => /\p{L}/u.test(char)) ?? "");
  return letters.join("").toUpperCase() || "?";
}
