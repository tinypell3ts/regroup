import { z } from "zod";
import type { Member } from "./spaces";

// People as others see them: a name and a photo of their own, kept with
// their account rather than in any one space, so they're the same in
// every space. Without them, a person goes by the start of their email.

export const MAX_NAME = 60;

/** A name as typed: trimmed, and none at all if it's empty. */
export const PersonName = z
  .string()
  .trim()
  .max(MAX_NAME)
  .transform((name) => (name === "" ? null : name));

/** What `PUT /me/profile` takes. */
export const Profile = z.object({ name: PersonName.nullable() });
export type Profile = z.infer<typeof Profile>;

/** A profile photo: a small square made on the device, and at most this many bytes. */
export const PHOTO_PIXELS = 256;
export const MAX_PHOTO_BYTES = 200_000;

/**
 * The middle square of a photo, and the size to draw it: at most
 * PHOTO_PIXELS across, never larger than the photo itself.
 */
export function photoSquare(width: number, height: number): { from: { x: number; y: number; width: number; height: number }; to: { width: number; height: number } } {
  const side = Math.min(width, height);
  const size = Math.max(1, Math.min(PHOTO_PIXELS, side));
  return { from: { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }, to: { width: size, height: size } };
}

/** Where R2 keeps a person's photo, by the hash of its content. */
export function photoKey(hash: string): string {
  return `people/${hash}`;
}

/** What to call someone: their name, else the start of their email ("lily" for lily@example.com). */
export function nameOf(member: Pick<Member, "email" | "name">): string {
  return member.name ?? member.email.split("@")[0] ?? member.email;
}
