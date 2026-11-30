import { z } from "zod";
import { MIN_SCHEMA_VERSION, SCHEMA_VERSION, type Change } from "./change";
import { decode, isTooFarAhead } from "./hlc";
import { wins } from "./merge";

// What the server does with each change a device sends it.

export const Refusal = z.enum(["wrong_space", "wrong_user", "not_yours", "schema_too_old", "schema_too_new", "clock_ahead", "invalid_clock"]);
export type Refusal = z.infer<typeof Refusal>;

export type Verdict =
  // Not taken: the device keeps it in its outbox.
  | { kind: "refuse"; reason: Refusal }
  // Already in the log: acknowledged again, nothing else happens.
  | { kind: "duplicate" }
  // Logged and passed on. `wins` says whether it also replaces the field's
  // current value; a change that loses is still logged, since every device
  // applies the same rule and ignores it too.
  | { kind: "accept"; wins: boolean };

export type JudgeContext = Readonly<{
  spaceId: string;
  // The user whose session sent it: a change can't claim to be someone else's.
  userId: string;
  now: number;
  alreadyLogged: boolean;
  currentHlc: string | undefined;
  // Who made the row, for a table whose rows only their maker may change
  // (`OWNED_TABLES`); undefined for a row not seen yet, or any other table.
  owner?: string | undefined;
}>;

/** Tables whose rows only the person who made them may change: their own words and reactions. */
export const OWNED_TABLES: ReadonlySet<string> = new Set(["comment", "reaction"]);

export function judge(change: Change, context: JudgeContext): Verdict {
  if (change.spaceId !== context.spaceId) return { kind: "refuse", reason: "wrong_space" };
  if (change.userId !== context.userId) return { kind: "refuse", reason: "wrong_user" };
  if (context.alreadyLogged) return { kind: "duplicate" };
  if (OWNED_TABLES.has(change.table) && context.owner !== undefined && context.owner !== change.userId) return { kind: "refuse", reason: "not_yours" };
  if (change.schemaVersion < MIN_SCHEMA_VERSION) return { kind: "refuse", reason: "schema_too_old" };
  if (change.schemaVersion > SCHEMA_VERSION) return { kind: "refuse", reason: "schema_too_new" };
  const reading = decode(change.hlc);
  if (!reading) return { kind: "refuse", reason: "invalid_clock" };
  if (isTooFarAhead(reading, context.now)) return { kind: "refuse", reason: "clock_ahead" };
  return { kind: "accept", wins: wins(change.hlc, context.currentHlc) };
}
