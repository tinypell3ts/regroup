import type { LocalStore } from "@tiny-planner/core";
import { useEffect, useState, type DependencyList } from "react";
import { onStoreChanged, openStore } from "./store";

/**
 * Runs `query` on the local store, and again whenever the store changes
 * (an edit here, or another device's arriving). Undefined until the first
 * answer.
 */
export function useStoreQuery<T>(query: (store: LocalStore) => Promise<T>, deps: DependencyList): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    // Only the latest run's answer is kept, whichever finishes first.
    let latest = 0;
    let live = true;
    const run = () => {
      const mine = ++latest;
      openStore()
        .then(query)
        .then((answer) => {
          if (live && mine === latest) setValue(() => answer);
        })
        .catch((e: unknown) => console.error("query:", e));
    };
    run();
    const stop = onStoreChanged(run);
    return () => {
      live = false;
      stop();
    };
    // The caller's deps decide when the query itself changes.
  }, deps);
  return value;
}
