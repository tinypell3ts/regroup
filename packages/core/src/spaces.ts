import { z } from "zod";
import { Credentials } from "./auth";

// Spaces, members and invites: the rules the device and the Worker share.
// A space is a group of projects; every member can see and edit all of
// it. You join one with an invite code from a member.

export const SpaceName = z.string().trim().min(1).max(60);
export const DEFAULT_SPACE_NAME = "My space";

export const Space = z.object({ id: z.string(), name: SpaceName });
export type Space = z.infer<typeof Space>;

/** Signing up: credentials, and optionally a name for the account's first space. */
export const SignUp = Credentials.extend({ spaceName: SpaceName.optional() });
export type SignUp = z.infer<typeof SignUp>;

export const Spaces = z.object({ spaces: z.array(Space) });
export type Spaces = z.infer<typeof Spaces>;

// Invite codes are read aloud and typed on a phone, so they use Crockford's
// base 32: digits and capitals without I, L, O and U. Ten characters is 50
// random bits, far too many to guess, and a code works once, within a week.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 10;
export const INVITE_MS = 7 * 24 * 60 * 60 * 1000;

/** A new invite code, as it's shown: `ABCDE-FGHJK`. */
export function newInviteCode(random: Uint8Array = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))): string {
  if (random.length < CODE_LENGTH) throw new RangeError(`an invite code needs ${CODE_LENGTH} random bytes`);
  // 256 is a multiple of 32, so every character is equally likely.
  const chars = Array.from(random.subarray(0, CODE_LENGTH), (byte) => ALPHABET[byte % 32] ?? "0").join("");
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/**
 * A typed code as it's stored, or undefined if it can't be one: case,
 * spaces and dashes don't matter, and O, I and L read as 0, 1 and 1.
 */
export function normalizeInviteCode(typed: string): string | undefined {
  const code = typed
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (code.length !== CODE_LENGTH || [...code].some((c) => !ALPHABET.includes(c))) return undefined;
  return code;
}

export type InviteTimes = { expiresAt: number; usedAt: number | null };

/** Whether an invite can still be redeemed at `now`. */
export function inviteState(invite: InviteTimes, now: number): "usable" | "used" | "expired" {
  if (invite.usedAt !== null) return "used";
  return now >= invite.expiresAt ? "expired" : "usable";
}

export const Invite = z.object({ code: z.string(), expiresAt: z.int() });
export type Invite = z.infer<typeof Invite>;

export const Redeem = z.object({ code: z.string().max(40) });
export type Redeem = z.infer<typeof Redeem>;
