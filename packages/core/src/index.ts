// The rules every device and the server must apply the same way: the
// clock, the change format, merging and scheduling. Pure TypeScript with
// no platform imports, so the app and the Worker can both run it.
export * as hlc from "./hlc";
export type { Hlc } from "./hlc";
export { Change, EncodedHlc, FieldValue, SCHEMA_VERSION } from "./change";
export { applyChange, applyChanges, valuesOf, wins, type FieldVersion, type RowVersions } from "./merge";
