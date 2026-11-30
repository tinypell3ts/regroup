import { isMacOS } from "./platform";

// The window around the app, following the theme: on Android the status
// and navigation bars' icons, dark on a light theme and light on a dark
// one; on the Mac the window's own light or dark look (its menus and
// scrollbars) and its background, which shows for a moment as it resizes.

declare global {
  interface Window {
    /** On Android, sets the system bars' icons for a light or dark theme. */
    RegroupWindow?: { setDark(dark: boolean): void };
  }
}

export function followTheme(dark: boolean, background: string): void {
  window.RegroupWindow?.setDark(dark);
  if (!isMacOS) return;
  // Loaded only when needed, so this file can be tested without Tauri.
  import("@tauri-apps/api/window")
    .then(async ({ getCurrentWindow }) => {
      const window = getCurrentWindow();
      await window.setTheme(dark ? "dark" : "light");
      await window.setBackgroundColor(background);
    })
    .catch((e: unknown) => console.warn("the window's look:", e));
}
