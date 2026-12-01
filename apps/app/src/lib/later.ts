// Code What's on doesn't need, which is most of the app's: the editor
// (TipTap and ProseMirror) and the calendar. Each loads the first time
// it's shown, and in the background once the app has opened, so even its
// first use doesn't wait.

export const loadEditor = () => import("@/components/SharedDocEditor");
export const loadCalendar = () => import("@/components/ui/calendar");

/** Once the app has opened and is idle, fetches what loads later. */
export function loadTheRestSoon(): void {
  const load = () => {
    void loadEditor();
    void loadCalendar();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(load, { timeout: 2000 });
  else setTimeout(load, 500);
}
