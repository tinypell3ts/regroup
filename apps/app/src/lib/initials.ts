// A person's initials, for the circle that stands for them, from the start
// of their email: "lily@…" is L, "andy.kitt@…" is AK.
export function initialsOf(email: string): string {
  const name = email.split("@")[0] ?? "";
  const parts = name.split(/[._+-]+/).filter((part) => /\p{L}/u.test(part));
  const letters = parts.slice(0, 2).map((part) => [...part].find((char) => /\p{L}/u.test(char)) ?? "");
  return letters.join("").toUpperCase() || "?";
}
