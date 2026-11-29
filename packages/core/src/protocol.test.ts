import { describe, expect, test } from "bun:test";
import { SCHEMA_VERSION, type Change } from "./change";
import { encode } from "./hlc";
import { BATCH_SIZE, parseClientMessage, parseServerMessage, type ClientMessage, type ServerMessage } from "./protocol";

const change: Change = {
  id: Bun.randomUUIDv7(),
  spaceId: Bun.randomUUIDv7(),
  table: "item",
  rowId: Bun.randomUUIDv7(),
  field: "title",
  value: "Paint hall",
  hlc: encode({ wall: 1_764_460_800_000, counter: 0, node: "device-a" }),
  userId: "user_1",
  schemaVersion: SCHEMA_VERSION,
};
const json = (value: unknown) => JSON.stringify(value);

describe("parseClientMessage", () => {
  test.each<[string, ClientMessage]>([
    ["a push", { type: "push", changes: [change] }],
    ["an empty push", { type: "push", changes: [] }],
    ["a pull from the start", { type: "pull", after: 0 }],
    ["a pull after a sequence number", { type: "pull", after: 42 }],
    ["a document sync", { type: "doc_sync", docId: "notes", stateVector: "AA==" }],
    ["a document update", { type: "doc_update", docId: "notes", update: "AQKtrvaQDwAHAQdkZWZhdWx0AwlwYXJhZ3JhcGgA" }],
  ])("reads %s", (_, message) => {
    expect(parseClientMessage(json(message))).toEqual(message);
  });

  test.each([
    ["text that isn't JSON", "push"],
    ["an unknown type", json({ type: "shout" })],
    ["a push holding a bad change", json({ type: "push", changes: [{ ...change, value: [1] }] })],
    ["a push over the batch size", json({ type: "push", changes: Array(BATCH_SIZE + 1).fill(change) })],
    ["a pull from a negative number", json({ type: "pull", after: -1 })],
    ["a document id with capitals", json({ type: "doc_sync", docId: "Notes", stateVector: "AA==" })],
    ["a document update that isn't base64", json({ type: "doc_update", docId: "notes", update: "not base64!" })],
  ])("rejects %s", (_, text) => {
    expect(parseClientMessage(text)).toBeUndefined();
  });
});

describe("parseServerMessage", () => {
  test.each<[string, ServerMessage]>([
    ["an ack", { type: "ack", accepted: [change.id], refused: [{ id: "x", reason: "clock_ahead" }] }],
    ["changes", { type: "changes", changes: [{ seq: 1, change }] }],
    ["caught up on an empty log", { type: "caught_up", upTo: 0 }],
    ["an error", { type: "error", message: "not a message" }],
    ["a document sync reply", { type: "doc_sync", docId: "notes", update: "AAA=", stateVector: "AA==" }],
    ["another device's document edits", { type: "doc_update", docId: "notes", update: "AAA=" }],
  ])("reads %s", (_, message) => {
    expect(parseServerMessage(json(message))).toEqual(message);
  });

  test.each([
    ["an unknown refusal", json({ type: "ack", accepted: [], refused: [{ id: "x", reason: "bored" }] })],
    ["a change at sequence 0", json({ type: "changes", changes: [{ seq: 0, change }] })],
  ])("rejects %s", (_, text) => {
    expect(parseServerMessage(text)).toBeUndefined();
  });
});
