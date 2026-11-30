// How large the interface is drawn. Everything is sized in rem, from the
// root's size, so zooming changes that one size and the whole interface
// scales evenly. With a mouse the root is Linear's 13px, and the macOS
// top bars stay 44 points, in line with the traffic lights. On a touch
// screen the root is the system's own text size (Android's font size
// setting, which the web view applies), and zoom is a share of it.

export const BASE_FONT_PX = 13;
const touch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
export const ZOOM_LEVELS = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6] as const;
const KEY = "tiny-planner.zoom";

/** The next level up or down from `current`, staying at the ends. */
export function stepZoom(current: number, by: 1 | -1): number {
  const at = ZOOM_LEVELS.findIndex((level) => level >= current - 0.001);
  const index = at < 0 ? ZOOM_LEVELS.length - 1 : at;
  const exact = Math.abs((ZOOM_LEVELS[index] ?? 1) - current) < 0.001;
  const next = by === 1 ? (exact ? index + 1 : index) : index - 1;
  return ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, Math.max(0, next))] ?? 1;
}

/** A saved level, if it's one of ours. */
export function parseZoom(saved: string | null): number {
  const value = Number(saved);
  return ZOOM_LEVELS.some((level) => level === value) ? value : 1;
}

let zoom = 1;

function apply(level: number): void {
  zoom = level;
  document.documentElement.style.fontSize = touch() ? `${level * 100}%` : `${BASE_FONT_PX * level}px`;
  // A per-device preference: if storage isn't there, the size just isn't remembered.
  try {
    localStorage.setItem(KEY, String(level));
  } catch {
    // Not remembered.
  }
}

/** Draws the interface at the size this device last used. */
export function restoreZoom(): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Nothing remembered.
  }
  apply(parseZoom(saved));
}

export const zoomIn = () => apply(stepZoom(zoom, 1));
export const zoomOut = () => apply(stepZoom(zoom, -1));
export const resetZoom = () => apply(1);
