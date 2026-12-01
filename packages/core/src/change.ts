import { z } from "zod";
import { decode } from "./hlc";

// One edit to one field of one row. Creating a row is a change per field;
// deleting one is a change to its `deleted_at`. Every device and the
// server exchange nothing but these.

// The version of the synced schema this build writes. A change records
// the version it was written under, so the server can refuse changes too
// old to read.
export const SCHEMA_VERSION = 10;

// The oldest schema version the server still reads.
export const MIN_SCHEMA_VERSION = 1;

const identifier = z.string().regex(/^[a-z][a-z0-9_]*$/);

// The longest text a field can hold: far more than any title or name,
// so only a runaway value is refused, on the device before it's saved and
// by the server.
export const MAX_FIELD_TEXT = 100_000;

// Fields hold plain values only: text (dates are `YYYY-MM-DD` text),
// numbers, booleans and null. Lists are link tables, and documents sync
// as Yjs updates, never as field values.
export const FieldValue = z.union([z.string().max(MAX_FIELD_TEXT), z.number(), z.boolean(), z.null()]);
export type FieldValue = z.infer<typeof FieldValue>;

export const EncodedHlc = z.string().refine((text) => decode(text) !== undefined, {
  message: "not an encoded clock reading",
});

export const Change = z.object({
  id: z.uuid({ version: "v7" }),
  spaceId: z.uuid({ version: "v7" }),
  table: identifier,
  rowId: z.uuid({ version: "v7" }),
  field: identifier,
  value: FieldValue,
  // The clock reading's node is the device that made the change.
  hlc: EncodedHlc,
  userId: z.string().min(1),
  schemaVersion: z.int().positive(),
});
export type Change = z.infer<typeof Change>;
