// On macOS the window has no title bar of its own: the app's top bars
// take its place, with the traffic lights over the sidebar's.
export const isMacOS = /Macintosh/.test(navigator.userAgent);

/** Marks <html> with the platform, for CSS (the `mac:` variant). */
export function markPlatform(): void {
  if (isMacOS) document.documentElement.classList.add("platform-macos");
}
