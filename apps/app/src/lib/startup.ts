import { useEffect, useState } from "react";

// The app opening: when it's ready to show (Android keeps its splash
// screen up until then), and how long it took, step by step: each step's time since
// the page started, and, once What's on is drawn with your tasks, the
// whole lot reported. On Android that goes to `reportFullyDrawn()`, so
// Android logs its own "Fully drawn" time, and to the log with the steps
// (`scripts/cold-start.sh` reads both); elsewhere to the console.

declare global {
  interface Window {
    /** On Android, reports the app fully drawn, with the steps that led there. */
    RegroupStartup?: { ready(): void; fullyDrawn(steps: string, pageNow: number): void };
  }
}

type Step = readonly [name: string, ms: number];

/** How long anything waiting for the app to open waits at most: on the sign-in screen, say, it never does. */
const OPENED_AT_MOST_MS = 3000;

let markOpened: () => void = () => undefined;
const opened = new Promise<void>((resolve) => {
  markOpened = resolve;
});
if (typeof window !== "undefined") setTimeout(() => markOpened(), OPENED_AT_MOST_MS);

/**
 * Once the app has opened: What's on drawn with your tasks, or a few
 * seconds on, whichever is first. Work that can wait (syncing) waits for
 * it, so it doesn't slow the first draw.
 */
export function whenOpened(): Promise<void> {
  return opened;
}

/** Whether the app has opened yet (`whenOpened`), for what can wait to be drawn. */
export function useOpened(): boolean {
  const [is, set] = useState(false);
  useEffect(() => {
    let live = true;
    void opened.then(() => live && set(true));
    return () => {
      live = false;
    };
  }, []);
  return is;
}

const steps: Step[] = [];
let reported = false;

/** Notes the time a step of opening was reached, the first time only. */
export function markStartup(name: string, now = performance.now()): void {
  if (reported || steps.some(([step]) => step === name)) return;
  steps.push([name, Math.round(now)]);
}

/** The steps as one line: "script 312, session 340, …". */
export function stepsLine(list: readonly Step[]): string {
  return list.map(([name, ms]) => `${name} ${ms}`).join(", ");
}

/**
 * The page has something to show: What's on with your tasks, or the
 * sign-in screen. On Android the splash screen stays up until then.
 */
export function readyToShow(): void {
  window.RegroupStartup?.ready();
}

/** What's on is drawn with your tasks: reported once, the first time. */
export function reportFullyDrawn(): void {
  if (reported) return;
  const now = performance.now();
  markStartup("fully drawn", now);
  reported = true;
  const line = stepsLine(steps);
  if (window.RegroupStartup) window.RegroupStartup.fullyDrawn(line, now);
  else console.info(`opening: ${line}`);
  markOpened();
}
