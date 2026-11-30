import { addDays, daysBetween } from "./dates";

// The scheduling rules, for items and for projects alike: what's
// blocked, which dependencies make a loop, which items start too early,
// and how to move later what depends on something. Dependencies are
// finish to start only: the blocked one can't start before its blocker
// is due. Dates are calendar days; nothing here moves anything by itself.

/** What the rules need to know of an item or a project. */
export type Task = Readonly<{
  id: string;
  startDate: string | null;
  dueDate: string | null;
  /** A single day: its due date. */
  isMilestone: boolean;
  /** Done or cancelled: it no longer holds anything up, and isn't held up. */
  finished: boolean;
}>;

/** `blockedId` can't start before `blockerId` is due. */
export type Dependency = Readonly<{ blockerId: string; blockedId: string }>;

/** The day a task starts: its start date, or its due date if it has no start (and always, for a milestone). */
export function startOf(task: Task): string | null {
  return task.isMilestone ? task.dueDate : (task.startDate ?? task.dueDate);
}

/** The day a task ends: its due date, or its start date if it has no due date. */
export function endOf(task: Task): string | null {
  return task.dueDate ?? (task.isMilestone ? null : task.startDate);
}

/**
 * Whether a task is blocked: something it depends on isn't finished. A
 * dependency on something that doesn't exist (deleted, say) doesn't count.
 */
export function isBlocked(id: string, tasks: ReadonlyMap<string, Task>, dependencies: readonly Dependency[]): boolean {
  return dependencies.some((d) => d.blockedId === id && tasks.has(d.blockerId) && tasks.get(d.blockerId)?.finished === false);
}

function blockersOf(dependencies: readonly Dependency[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const d of dependencies) map.set(d.blockedId, [...(map.get(d.blockedId) ?? []), d.blockerId]);
  return map;
}

function dependantsOf(dependencies: readonly Dependency[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const d of dependencies) map.set(d.blockerId, [...(map.get(d.blockerId) ?? []), d.blockedId]);
  return map;
}

/** Whether making `blockedId` depend on `blockerId` would make a loop (or depend on itself). */
export function wouldLoop(dependencies: readonly Dependency[], blockerId: string, blockedId: string): boolean {
  if (blockerId === blockedId) return true;
  // A loop, if the blocker already waits (however indirectly) on the blocked.
  const dependants = dependantsOf(dependencies);
  const seen = new Set<string>();
  const queue = [blockedId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (id === blockerId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(dependants.get(id) ?? []));
  }
  return false;
}

/**
 * Every task caught in a loop of dependencies. The app refuses a link that
 * would make one, but two devices can each add half of one offline, so
 * loops that arrive through sync are found here and flagged.
 */
export function inLoops(dependencies: readonly Dependency[]): Set<string> {
  // Tarjan's strongly connected components: a component of more than one
  // task, or one that depends on itself, is a loop.
  const dependants = dependantsOf(dependencies);
  const nodes = new Set(dependencies.flatMap((d) => [d.blockerId, d.blockedId]));
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const looped = new Set<string>();
  let next = 0;

  const visit = (id: string): void => {
    index.set(id, next);
    low.set(id, next);
    next++;
    stack.push(id);
    onStack.add(id);
    for (const to of dependants.get(id) ?? []) {
      if (!index.has(to)) {
        visit(to);
        low.set(id, Math.min(low.get(id) ?? next, low.get(to) ?? next));
      } else if (onStack.has(to)) {
        low.set(id, Math.min(low.get(id) ?? next, index.get(to) ?? next));
      }
    }
    if (low.get(id) !== index.get(id)) return;
    const component: string[] = [];
    let member: string | undefined;
    do {
      member = stack.pop();
      if (member === undefined) break;
      onStack.delete(member);
      component.push(member);
    } while (member !== id);
    const selfLoop = component.length === 1 && (dependants.get(id) ?? []).includes(id);
    if (component.length > 1 || selfLoop) component.forEach((m) => looped.add(m));
  };

  for (const id of nodes) if (!index.has(id)) visit(id);
  return looped;
}

/** A blocked task that starts before its blocker is due, and by how many days. */
export type Conflict = Readonly<{ blockerId: string; blockedId: string; days: number }>;

/**
 * The dependencies whose blocked task starts before its blocker is due.
 * Starting on the day the blocker is due is fine. Finished tasks don't
 * conflict, and nor do tasks without the dates to tell.
 */
export function conflicts(tasks: ReadonlyMap<string, Task>, dependencies: readonly Dependency[]): Conflict[] {
  const found: Conflict[] = [];
  for (const d of dependencies) {
    const blocker = tasks.get(d.blockerId);
    const blocked = tasks.get(d.blockedId);
    if (!blocker || !blocked || blocker.finished || blocked.finished) continue;
    const end = endOf(blocker);
    const start = startOf(blocked);
    if (end === null || start === null || start >= end) continue;
    found.push({ blockerId: d.blockerId, blockedId: d.blockedId, days: daysBetween(start, end) });
  }
  return found;
}

/** A task's new dates. */
export type Move = Readonly<{ id: string; startDate: string | null; dueDate: string | null }>;

/**
 * Moves later, keeping their lengths, everything that depends (however
 * indirectly) on `rootId` and would otherwise start before what it depends
 * on is due, as little as needed, so nothing downstream conflicts. Nothing
 * moves earlier, finished tasks don't move, and tasks in a loop are left
 * where they are. Returns only the tasks that move.
 */
export function shiftDependants(rootId: string, tasks: ReadonlyMap<string, Task>, dependencies: readonly Dependency[]): Move[] {
  const dependants = dependantsOf(dependencies);
  const blockers = blockersOf(dependencies);
  const looped = inLoops(dependencies);

  // Everything downstream of the root, in an order where each task comes
  // after everything it depends on (Kahn's algorithm over that part).
  const downstream = new Set<string>();
  const queue = [...(dependants.get(rootId) ?? [])];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (downstream.has(id) || id === rootId || looped.has(id)) continue;
    downstream.add(id);
    queue.push(...(dependants.get(id) ?? []));
  }
  const waiting = new Map<string, number>();
  for (const id of downstream) waiting.set(id, (blockers.get(id) ?? []).filter((b) => downstream.has(b)).length);
  const ready = [...downstream].filter((id) => waiting.get(id) === 0);
  const order: string[] = [];
  for (let id = ready.shift(); id !== undefined; id = ready.shift()) {
    order.push(id);
    for (const next of dependants.get(id) ?? []) {
      if (!downstream.has(next)) continue;
      const left = (waiting.get(next) ?? 1) - 1;
      waiting.set(next, left);
      if (left === 0) ready.push(next);
    }
  }

  const current = new Map(tasks);
  const moves = new Map<string, Move>();
  for (const id of order) {
    const task = current.get(id);
    const start = task ? startOf(task) : null;
    if (!task || task.finished || start === null) continue;
    // It can start once every unfinished blocker it has is due.
    let earliest: string | null = null;
    for (const blockerId of blockers.get(id) ?? []) {
      const blocker = current.get(blockerId);
      const end = blocker && !blocker.finished ? endOf(blocker) : null;
      if (end !== null && (earliest === null || end > earliest)) earliest = end;
    }
    if (earliest === null || start >= earliest) continue;
    const days = daysBetween(start, earliest);
    const moved: Task = {
      ...task,
      startDate: task.startDate === null ? null : addDays(task.startDate, days),
      dueDate: task.dueDate === null ? null : addDays(task.dueDate, days),
    };
    current.set(id, moved);
    moves.set(id, { id, startDate: moved.startDate, dueDate: moved.dueDate });
  }
  return [...moves.values()];
}

/**
 * Shifts dependants for every conflict at once: the moves that leave none
 * (among tasks not caught in a loop), each task moving once, to where it
 * ends up. Shifting what's after one blocker can make a new conflict
 * further on, so it repeats until nothing more moves.
 */
export function resolveConflicts(tasks: ReadonlyMap<string, Task>, dependencies: readonly Dependency[]): Move[] {
  const current = new Map(tasks);
  const moved = new Map<string, Move>();
  for (let round = 0; round <= current.size; round++) {
    const blockers = [...new Set(conflicts(current, dependencies).map((c) => c.blockerId))];
    let changed = false;
    for (const blockerId of blockers) {
      for (const move of shiftDependants(blockerId, current, dependencies)) {
        const task = current.get(move.id);
        if (!task) continue;
        current.set(move.id, { ...task, startDate: move.startDate, dueDate: move.dueDate });
        moved.set(move.id, move);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return [...moved.values()];
}
