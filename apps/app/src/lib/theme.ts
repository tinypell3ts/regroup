import { useEffect, useState } from "react";
import { z } from "zod";
import { THEME_VARS, hexOf, paletteOf, varsOf } from "./theme-colours";
import { followTheme } from "./window-look";

// This device's look: Black (dark), White (light), or a gradient of two
// hues, light or dark, washing the window. It's kept in local
// storage, twice: the choice itself, and what to set on the page for it,
// which public/theme-boot.js puts back before the page is first drawn, so
// another theme never flashes first.

const hue = z.number().min(0).max(360);

export const Theme = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("black") }),
  z.object({ kind: z.literal("white") }),
  z.object({ kind: z.literal("gradient"), from: hue, to: hue, dark: z.boolean() }),
]);
export type Theme = z.infer<typeof Theme>;

/** What the page needs for a theme: dark or not, washed in a gradient or not, and any colours to set. */
export type Boot = { dark: boolean; gradient: boolean; vars: Record<string, string> };

/** The ready-made gradients: soft pastels, each of two hues. */
export const PRESETS: readonly { name: string; from: number; to: number }[] = [
  { name: "Peach", from: 55, to: 15 },
  { name: "Rose", from: 355, to: 320 },
  { name: "Lavender", from: 300, to: 255 },
  { name: "Sky", from: 235, to: 195 },
  { name: "Mint", from: 165, to: 130 },
  { name: "Lemon", from: 100, to: 60 },
];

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
  if (theme.kind !== "gradient") return { dark: theme.kind === "black", gradient: false, vars: {} };
  return { dark: theme.dark, gradient: true, vars: varsOf(paletteOf(theme.from, theme.to, theme.dark)) };
}

// The page's own colour under each theme, for the window behind it: the
// canvas in index.css for Black and White, the off-white or off-black
// otherwise.
export function backgroundOf(theme: Theme): string {
  if (theme.kind === "black") return "#08090a";
  if (theme.kind === "white") return "#fcfcfd";
  return hexOf(paletteOf(theme.from, theme.to, theme.dark).tokens.canvas);
}

/** Has the window around the app follow a theme. */
export function followSavedTheme(): void {
  const theme = savedTheme();
  followTheme(bootOf(theme).dark, backgroundOf(theme));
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
  root.classList.toggle("gradient", boot.gradient);
  // Another theme's colours go, then this one's come.
  for (const name of THEME_VARS) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(boot.vars)) root.style.setProperty(name, value);
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    localStorage.setItem(BOOT_KEY, JSON.stringify(boot));
  } catch {
    // Storage can be unavailable; the theme shows, but isn't kept.
  }
  followTheme(boot.dark, backgroundOf(theme));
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
