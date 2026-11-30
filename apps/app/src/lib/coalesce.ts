// Runs `run` at once, then at most once per `ms` while calls keep coming:
// calls in between are gathered into one at the end of the wait, so the
// last call is never lost. Used where a burst of calls (hundreds of notes'
// words arriving on connecting) would otherwise each redraw the screen.

type Schedule = (ms: number, run: () => void) => void;

const realSchedule: Schedule = (ms, run) => void setTimeout(run, ms);

export function coalesce(run: () => void, ms: number, schedule: Schedule = realSchedule): () => void {
  let waiting = false;
  let again = false;
  const fire = () => {
    run();
    waiting = true;
    schedule(ms, () => {
      waiting = false;
      if (!again) return;
      again = false;
      fire();
    });
  };
  return () => {
    if (waiting) again = true;
    else fire();
  };
}
