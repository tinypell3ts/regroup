// How long the app takes to open, step by step: each step's time since
// the page started, and, once What's on is drawn with your tasks, the
// whole lot reported. On Android that goes to `reportFullyDrawn()`, so
// Android logs its own "Fully drawn" time, and to the log with the steps
// (`scripts/cold-start.sh` reads both); elsewhere to the console.

declare global {
  interface Window {
    /** On Android, reports the app fully drawn, with the steps that led there. */
    RegroupStartup?: { fullyDrawn(steps: string, pageNow: number): void };
  }
}

type Step = readonly [name: string, ms: number];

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

/** What's on is drawn with your tasks: reported once, the first time. */
export function reportFullyDrawn(): void {
  if (reported) return;
  const now = performance.now();
  markStartup("fully drawn", now);
  reported = true;
  const line = stepsLine(steps);
  if (window.RegroupStartup) window.RegroupStartup.fullyDrawn(line, now);
  else console.info(`opening: ${line}`);
}
