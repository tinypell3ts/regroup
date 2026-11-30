import { openUrl } from "@tauri-apps/plugin-opener";

/** Opens a web address in the browser (or the site's own app on a phone); nothing else. */
export function openLink(url: string | null): void {
  if (url === null || !/^https?:\/\//i.test(url)) return;
  openUrl(url).catch((e: unknown) => console.error("opening a link:", e));
}
