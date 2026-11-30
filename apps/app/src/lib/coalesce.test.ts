import { describe, expect, test } from "bun:test";
import { coalesce } from "./coalesce";

function setup() {
  const timers: (() => void)[] = [];
  let runs = 0;
  const call = coalesce(() => runs++, 100, (_ms, run) => void timers.push(run));
  const elapse = () => timers.splice(0).forEach((t) => t());
  return { call, elapse, runs: () => runs };
}

describe("coalesce", () => {
  test("the first call runs at once", () => {
    const { call, runs } = setup();
    call();
    expect(runs()).toBe(1);
  });

  test("a burst of calls runs once at once and once at the end", () => {
    const { call, elapse, runs } = setup();
    for (let i = 0; i < 50; i++) call();
    expect(runs()).toBe(1);
    elapse();
    expect(runs()).toBe(2);
    elapse();
    expect(runs()).toBe(2);
  });

  test("a call after a quiet wait runs at once again", () => {
    const { call, elapse, runs } = setup();
    call();
    elapse();
    call();
    expect(runs()).toBe(2);
  });
});
