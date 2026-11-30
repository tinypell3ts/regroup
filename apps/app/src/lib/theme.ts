import { useEffect, useState } from "react";
import { z } from "zod";

// This device's look: Black (dark) or White (light). It's kept in local
// storage, twice: the choice itself, and what to set on the page for it,
// which public/theme-boot.js puts back before the page is first drawn, so
// another theme never flashes first.

export const Theme = z.discriminatedUnion("kind", [z.object({ kind: z.literal("black") }), z.object({ kind: z.literal("white") })]);
export type Theme = z.infer<typeof Theme>;

/** What the page needs for a theme: dark or not, and any colours to set. */
export type Boot = { dark: boolean; vars: Record<string, string> };

const THEME_KEY = "regroup.theme";
// Read by public/theme-boot.js, so its name and shape are fixed.
const BOOT_KEY = "regroup.theme.boot";

export const BLACK: Theme = { kind: "black" };

/** A saved theme, or Black for nothing saved or anything unreadable. */
export function parseTheme(raw: string | null): Theme {
  if (raw === null) return BLACK;
  try {
    return Theme.safeParse(JSON.parse(raw)).data ?? BLACK;
  } catch {
    return BLACK;
  }
}

/** What to put on the page for a theme. */
export function bootOf(theme: Theme): Boot {
  return { dark: theme.kind === "black", vars: {} };
}

/** This device's theme. */
export function savedTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return BLACK;
  }
}

/** Shows a theme now, and keeps it for next time on this device. */
export function showTheme(theme: Theme): void {
  const boot = bootOf(theme);
  const root = document.documentElement;
  root.classList.toggle("dark", boot.dark);
  for (const [name, value] of Object.entries(boot.vars)) root.style.setProperty(name, value);
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    localStorage.setItem(BOOT_KEY, JSON.stringify(boot));
  } catch {
    // Storage can be unavailable; the theme shows, but isn't kept.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

const THEME_EVENT = "regroup-theme";

/** Calls `listener` when the theme changes; returns a function that stops it. */
export function onThemeChanged(listener: () => void): () => void {
  window.addEventListener(THEME_EVENT, listener);
  return () => window.removeEventListener(THEME_EVENT, listener);
}

/** This device's theme, kept current as it changes. */
export function useTheme(): Theme {
  const [theme, setTheme] = useState(savedTheme);
  useEffect(() => onThemeChanged(() => setTheme(savedTheme())), []);
  return theme;
}

export const WHITE: Theme = { kind: "white" };
