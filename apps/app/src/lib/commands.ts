// Commands that the keyboard and the command menu send to whichever part
// of the screen handles them: the sidebar makes areas and projects, the item list
// adds items, a project's tabs switch and make notes, the command menu
// opens itself, the account menu invites, joins and asks before signing out.
export type Command =
  | "new-item"
  | "new-note"
  | "new-section"
  | "make-task"
  | "theme"
  | "profile"
  | "new-project"
  | "new-area"
  | "turn-into"
  | "give-to"
  | "do-today"
  | "choose-today"
  | "open-command-menu"
  | "sign-out"
  | "invite"
  | "join-space"
  | "toggle-timeline"
  | "show-tasks"
  | "show-notes";

const handlers = new Map<Command, Set<() => void>>();

/** Handles `command` until the returned function is called. */
export function onCommand(command: Command, handler: () => void): () => void {
  const set = handlers.get(command) ?? new Set();
  set.add(handler);
  handlers.set(command, set);
  return () => set.delete(handler);
}

let before: ((command: Command) => void) | undefined;

/** Runs before every command: the app closes a full-screen task or note first when the command acts on the page behind it. */
export function beforeCommands(prepare: (command: Command) => void): () => void {
  before = prepare;
  return () => {
    if (before === prepare) before = undefined;
  };
}

export function runCommand(command: Command): void {
  before?.(command);
  handlers.get(command)?.forEach((handler) => handler());
}

/** Whether a key press is someone typing, so a plain-letter shortcut mustn't act on it. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.closest("[role=menu], [role=listbox], [role=dialog]") !== null)
  );
}
