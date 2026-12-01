import { nameOf } from "./people";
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

/** Who a task can be given to, for a picker: you first, then everyone else by name. */
export function assigneeChoices<T extends Pick<Member, "id" | "email" | "name">>(members: readonly T[], meId: string | undefined): T[] {
  const others = members.filter((member) => member.id !== meId).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const me = members.find((member) => member.id === meId);
  return me ? [me, ...others] : others;
}

/** What to call whoever's doing a task: You, their name, or Anyone (for nobody, or someone who has left). */
export function assigneeLabel(id: string | null, members: readonly Pick<Member, "id" | "email" | "name">[], meId: string | undefined): string {
  if (id === null) return "Anyone";
  if (id === meId) return "You";
  const member = members.find((m) => m.id === id);
  return member ? nameOf(member) : "Anyone";
}
