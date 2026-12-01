import { claimsOnPick, localToday, type Item, type Member } from "@regroup/core";
import { change } from "./change";
import { currentUserId } from "./store";
import { useStoreQuery } from "./use-store-query";

const NONE: ReadonlySet<string> = new Set();

/** The tasks you've picked for today, by id. */
export function usePickedToday(): ReadonlySet<string> {
  const today = localToday();
  return (
    useStoreQuery(async (store) => {
      const me = currentUserId();
      return new Set((await store.picks(today)).filter((pick) => pick.day === today && pick.by === me).map((pick) => pick.itemId));
    }, [today]) ?? NONE
  );
}

/**
 * Picks a task for your today, or takes it off. In a shared space,
 * picking one that's nobody's makes it yours.
 */
export function setToday(task: Pick<Item, "id" | "assigneeId">, on: boolean, members: readonly Member[]): Promise<unknown> {
  const today = localToday();
  return change((store) => (on ? store.pick(task.id, today, claimsOnPick(task, members)) : store.unpick(task.id, today)));
}
