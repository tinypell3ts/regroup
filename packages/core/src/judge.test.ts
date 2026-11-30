import { describe, expect, test } from "bun:test";
import { SCHEMA_VERSION, type Change } from "./change";
import { MAX_DRIFT_MS, encode } from "./hlc";
import { judge, type JudgeContext, type Verdict } from "./judge";

const now = 1_764_460_800_000;
const spaceId = Bun.randomUUIDv7();
const stamp = (wall: number) => encode({ wall, counter: 0, node: "device-a" });

const change: Change = {
  id: Bun.randomUUIDv7(),
  spaceId,
  table: "item",
  rowId: Bun.randomUUIDv7(),
  field: "title",
  value: "Paint hall",
  hlc: stamp(now - 1000),
  userId: "user_1",
  schemaVersion: SCHEMA_VERSION,
};

const context: JudgeContext = { spaceId, userId: "user_1", now, alreadyLogged: false, currentHlc: undefined };

const cases: [string, Partial<Change>, Partial<JudgeContext>, Verdict][] = [
  ["a new field", {}, {}, { kind: "accept", wins: true }],
  ["a later edit to a field", {}, { currentHlc: stamp(now - 5000) }, { kind: "accept", wins: true }],
  ["an earlier edit to a field", {}, { currentHlc: stamp(now) }, { kind: "accept", wins: false }],
  ["a change already in the log", {}, { alreadyLogged: true }, { kind: "duplicate" }],
  ["a change for another space", { spaceId: Bun.randomUUIDv7() }, {}, { kind: "refuse", reason: "wrong_space" }],
  ["a duplicate for another space", { spaceId: Bun.randomUUIDv7() }, { alreadyLogged: true }, { kind: "refuse", reason: "wrong_space" }],
  ["a change claiming another user", { userId: "user_2" }, {}, { kind: "refuse", reason: "wrong_user" }],
  ["a duplicate claiming another user", { userId: "user_2" }, { alreadyLogged: true }, { kind: "refuse", reason: "wrong_user" }],
  ["an older schema version", { schemaVersion: 0 }, {}, { kind: "refuse", reason: "schema_too_old" }],
  ["a change from a device a version behind", { schemaVersion: SCHEMA_VERSION - 1 }, {}, { kind: "accept", wins: true }],
  ["a newer schema version", { schemaVersion: SCHEMA_VERSION + 1 }, {}, { kind: "refuse", reason: "schema_too_new" }],
  ["a clock just inside the limit", { hlc: stamp(now + MAX_DRIFT_MS) }, {}, { kind: "accept", wins: true }],
  ["a clock past the limit", { hlc: stamp(now + MAX_DRIFT_MS + 1) }, {}, { kind: "refuse", reason: "clock_ahead" }],
  ["an unreadable clock", { hlc: "soon" }, {}, { kind: "refuse", reason: "invalid_clock" }],
  ["a new comment", { table: "comment", field: "body" }, {}, { kind: "accept", wins: true }],
  ["an edit to your own comment", { table: "comment", field: "body" }, { owner: "user_1" }, { kind: "accept", wins: true }],
  ["an edit to someone else's comment", { table: "comment", field: "body" }, { owner: "user_2" }, { kind: "refuse", reason: "not_yours" }],
  ["deleting someone else's comment", { table: "comment", field: "deleted_at", value: "2026-11-30T00:00:00.000Z" }, { owner: "user_2" }, { kind: "refuse", reason: "not_yours" }],
  ["taking back someone else's reaction", { table: "reaction", field: "deleted_at", value: "2026-11-30T00:00:00.000Z" }, { owner: "user_2" }, { kind: "refuse", reason: "not_yours" }],
  ["an edit to someone else's task", {}, { owner: "user_2" }, { kind: "accept", wins: true }],
  ["your comment sent again", { table: "comment", field: "body" }, { owner: "user_2", alreadyLogged: true }, { kind: "duplicate" }],
];

describe("judge", () => {
  test.each(cases)("%s", (_, changeOverride, contextOverride, expected) => {
    expect(judge({ ...change, ...changeOverride }, { ...context, ...contextOverride })).toEqual(expected);
  });
});
