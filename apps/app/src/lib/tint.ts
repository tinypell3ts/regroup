// A colour of its own for each project or person, from its id, for the
// letter tile a project without a photo shows and the circle behind a
// person's initials. Mid-light and fairly colourful, so white letters
// read on it in every theme.

/** The hue (0 to 359) an id always gets. */
export function hueOf(id: string): number {
  // FNV-1a, then mixed so ids that differ by a letter land far apart.
  let hash = 0x811c9dc5;
  for (const char of id) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) % 360;
}

/** The colour, as CSS, behind white letters. */
export function tintOf(id: string): string {
  return `oklch(0.52 0.13 ${hueOf(id)})`;
}
