// Code What's on doesn't need, which is most of the app's: the editor
// (TipTap and ProseMirror), the calendar, the other pages, Search and the
// dialogs. Each loads the first time it's shown, and in the background
// once the app has opened, so even its first use doesn't wait.

export const loadEditor = () => import("@/components/SharedDocEditor");
export const loadCalendar = () => import("@/components/ui/calendar");
export const loadItemDetail = () => import("@/components/ItemDetail");
export const loadNoteDetail = () => import("@/components/NoteDetail");
export const loadProjectView = () => import("@/components/ProjectView");
export const loadSpaceTimeline = () => import("@/components/SpaceTimeline");
export const loadTrashView = () => import("@/components/TrashView");
export const loadCommandMenu = () => import("@/components/CommandMenu");
export const loadThemePicker = () => import("@/components/ThemePicker");
export const loadProfileDialog = () => import("@/components/ProfileDialog");
export const loadSaveToRegroup = () => import("@/components/SaveToRegroup");

const ALL = [
  loadEditor,
  loadCalendar,
  loadItemDetail,
  loadNoteDetail,
  loadProjectView,
  loadSpaceTimeline,
  loadTrashView,
  loadCommandMenu,
  loadThemePicker,
  loadProfileDialog,
  loadSaveToRegroup,
];

/** Once the app has opened and is idle, fetches what loads later. */
export function loadTheRestSoon(): void {
  const load = () => {
    for (const fetch of ALL) void fetch();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(load, { timeout: 2000 });
  else setTimeout(load, 500);
}
