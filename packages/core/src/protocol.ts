import { z } from "zod";
import { Change } from "./change";
import { Refusal } from "./judge";

// The messages a device and the server exchange over the sync WebSocket,
// as JSON text.

// Sent as the WebSocket subprotocol, alongside the session token, since a
// browser's WebSocket can't set an Authorization header.
export const SUBPROTOCOL = "regroup.v1";

// The most changes in one message, either way.
export const BATCH_SIZE = 500;

// Documents sync as Yjs updates, base64 encoded. A document is at most
// a few megabytes, far more than any plan's text.
export const MAX_DOC_TEXT = 4_000_000;
// The most a document's whole state can be, merged: what fits in one
// row of a Durable Object's storage (2 MB), with room to spare.
export const MAX_DOC_BYTES = 1_900_000;
export const DocId = z.string().regex(/^[0-9a-z-]{1,64}$/);
const Base64 = z
  .string()
  .max(MAX_DOC_TEXT)
  .regex(/^[A-Za-z0-9+/]*={0,2}$/);

export const ClientMessage = z.discriminatedUnion("type", [
  // Changes from this device's outbox.
  z.object({ type: z.literal("push"), changes: z.array(Change).max(BATCH_SIZE) }),
  // Every change logged after sequence number `after`.
  z.object({ type: z.literal("pull"), after: z.int().nonnegative() }),
  // What this device has of a document (a Yjs state vector): the server
  // replies with what it's missing.
  z.object({ type: z.literal("doc_sync"), docId: DocId, stateVector: Base64 }),
  // Edits to a document the server may not have.
  z.object({ type: z.literal("doc_update"), docId: DocId, update: Base64 }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export const LoggedChange = z.object({ seq: z.int().positive(), change: Change });
export type LoggedChange = z.infer<typeof LoggedChange>;

export const ServerMessage = z.discriminatedUnion("type", [
  // What became of each change in a push, by change id.
  z.object({
    type: z.literal("ack"),
    accepted: z.array(z.string()),
    refused: z.array(z.object({ id: z.string(), reason: Refusal })),
  }),
  // Changes in log order: a reply to a pull, or new changes from another device.
  z.object({ type: z.literal("changes"), changes: z.array(LoggedChange).max(BATCH_SIZE) }),
  // The end of a reply to a pull: the device has every change up to `upTo`.
  z.object({ type: z.literal("caught_up"), upTo: z.int().nonnegative() }),
  // The reply to doc_sync: what the device was missing, and what the
  // server has, so the device can send what the server is missing.
  z.object({ type: z.literal("doc_sync"), docId: DocId, update: Base64, stateVector: Base64 }),
  // Another device's edits to a document.
  z.object({ type: z.literal("doc_update"), docId: DocId, update: Base64 }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;

function parseWith<T>(schema: z.ZodType<T>, text: string): T | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  const result = schema.safeParse(json);
  return result.success ? result.data : undefined;
}

/** A message from a device, or undefined if the text isn't one. */
export const parseClientMessage = (text: string) => parseWith(ClientMessage, text);

/** A message from the server, or undefined if the text isn't one. */
export const parseServerMessage = (text: string) => parseWith(ServerMessage, text);
