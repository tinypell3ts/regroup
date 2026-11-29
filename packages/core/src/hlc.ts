// A hybrid logical clock: wall-clock milliseconds plus a counter, plus the
// id of the device (node) that made the reading.
//
// Readings are totally ordered (wall, then counter, then node), and a
// reading taken after receiving another is always later than it, even if
// this device's wall clock is behind. Between readings taken without
// seeing each other, the wall clocks decide.

export type Hlc = Readonly<{
  wall: number;
  counter: number;
  node: string;
}>;

// The counter only climbs while wall-clock time stands still, so in
// practice it stays tiny. It's bounded so an encoded reading has a fixed
// width.
export const MAX_COUNTER = 0xffff;

// How far ahead of the server's clock a reading may be before the server
// refuses it. A device whose clock runs far ahead would otherwise drag
// every other device's clock forward with it, for good.
export const MAX_DRIFT_MS = 60 * 60 * 1000;

const WALL_DIGITS = 15;
const COUNTER_DIGITS = 4;
const NODE_PATTERN = /^[0-9a-z-]+$/;
const ENCODED_PATTERN = /^(\d{15}):([0-9a-f]{4}):([0-9a-z-]+)$/;

function make(wall: number, counter: number, node: string): Hlc {
  if (!Number.isSafeInteger(wall) || wall < 0 || wall >= 10 ** WALL_DIGITS) {
    throw new RangeError(`clock wall time out of range: ${wall}`);
  }
  if (counter > MAX_COUNTER) {
    throw new RangeError("clock counter overflowed");
  }
  if (!NODE_PATTERN.test(node)) {
    throw new RangeError(`clock node must be lowercase letters, digits and dashes: ${node}`);
  }
  return { wall, counter, node };
}

/** A device's clock before it has made or seen any change. */
export function start(node: string): Hlc {
  return make(0, 0, node);
}

/** The reading for a change made on this device. */
export function tick(local: Hlc, now: number): Hlc {
  const wall = Math.max(local.wall, now);
  const counter = wall === local.wall ? local.counter + 1 : 0;
  return make(wall, counter, local.node);
}

/** This device's clock after receiving a change stamped `remote`. */
export function receive(local: Hlc, remote: Hlc, now: number): Hlc {
  const wall = Math.max(local.wall, remote.wall, now);
  let counter: number;
  if (wall === local.wall && wall === remote.wall) {
    counter = Math.max(local.counter, remote.counter) + 1;
  } else if (wall === local.wall) {
    counter = local.counter + 1;
  } else if (wall === remote.wall) {
    counter = remote.counter + 1;
  } else {
    counter = 0;
  }
  return make(wall, counter, local.node);
}

/** Negative if `a` is earlier, positive if later, 0 only for the same reading. */
export function compare(a: Hlc, b: Hlc): number {
  if (a.wall !== b.wall) return a.wall < b.wall ? -1 : 1;
  if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1;
  if (a.node !== b.node) return a.node < b.node ? -1 : 1;
  return 0;
}

/** Whether the server should refuse a reading for running too far ahead of its own clock. */
export function isTooFarAhead(reading: Hlc, now: number, maxDriftMs = MAX_DRIFT_MS): boolean {
  return reading.wall - now > maxDriftMs;
}

/**
 * A reading as fixed-width text. Encoded readings sort as text (in
 * JavaScript and in SQLite) in the same order as `compare`.
 */
export function encode(reading: Hlc): string {
  const wall = String(reading.wall).padStart(WALL_DIGITS, "0");
  const counter = reading.counter.toString(16).padStart(COUNTER_DIGITS, "0");
  return `${wall}:${counter}:${reading.node}`;
}

/** The reading `encode` wrote, or undefined if the text isn't one. */
export function decode(text: string): Hlc | undefined {
  const match = ENCODED_PATTERN.exec(text);
  if (!match) return undefined;
  const [, wall, counter, node] = match;
  if (wall === undefined || counter === undefined || node === undefined) return undefined;
  const parsed = { wall: Number(wall), counter: Number.parseInt(counter, 16), node };
  return Number.isSafeInteger(parsed.wall) ? parsed : undefined;
}
