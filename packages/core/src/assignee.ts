import type { Member } from "./spaces";

// Who's doing a task: one person in the space, or nobody, which means
// anyone in it can. On your own there's nobody else to give a task to, so
// none of it shows until someone else joins; the field is the same either
// way.

type Someone = Pick<Member, "id">;

/** Whether a space shows who's doing its tasks: only once it has someone besides you. */
export function sharesTasks(members: readonly Someone[]): boolean {
  return members.length > 1;
}

/**
 * Who's doing a task: its person while they're in the space, else nobody
 * (null). Someone who has left reads as nobody, and the field is left as
 * it was in case they come back.
 */
export function assigneeOf(task: { assigneeId: string | null }, members: readonly Someone[]): string | null {
  const id = task.assigneeId;
  return id !== null && members.some((member) => member.id === id) ? id : null;
}
