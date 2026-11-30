// A gradient theme's colours, worked out from two hues and light or dark.
// Colours are OKLCH (lightness 0 to 1, colourfulness, hue in degrees),
// where lightness looks the same across hues, so holding it to a range
// keeps every hue as readable as any other: a light theme is always pale
// with dark text, a dark one always deep with light text. Pure, so the
// tests can check the contrast of every pair that matters.

export type Oklch = Readonly<{ l: number; c: number; h: number }>;

/** The colours a theme sets, by their names in index.css. */
export type Token = "canvas" | "surface-1" | "surface-2" | "surface-3" | "hairline" | "hairline-strong" | "ink" | "ink-muted" | "ink-subtle" | "accent-ink" | "accent-ink-hover" | "on-accent";

export type Palette = Readonly<{ tokens: Readonly<Record<Token, Oklch>>; stops: readonly [Oklch, Oklch] }>;

// Where a colour takes its hue: the gradient's start or end, the page's
// (the gradient where the main area sits), or none.
type HueAt = "from" | "to" | "page" | "grey";

type Recipe = Readonly<Record<Token, { l: number; c: number; at: HueAt }>> & { stop: { l: number; c: number } };

// Pale and soft: the gradient a pastel; the page a very light tint of the
// colour beside it, and surfaces a touch deeper; text near black.
const LIGHT: Recipe = {
  stop: { l: 0.93, c: 0.045 },
  canvas: { l: 0.975, c: 0.018, at: "page" },
  "surface-1": { l: 0.958, c: 0.022, at: "page" },
  "surface-2": { l: 0.94, c: 0.025, at: "page" },
  "surface-3": { l: 0.92, c: 0.028, at: "page" },
  hairline: { l: 0.875, c: 0.03, at: "page" },
  "hairline-strong": { l: 0.83, c: 0.034, at: "page" },
  ink: { l: 0.24, c: 0.02, at: "from" },
  "ink-muted": { l: 0.36, c: 0.02, at: "from" },
  "ink-subtle": { l: 0.5, c: 0.02, at: "from" },
  "accent-ink": { l: 0.5, c: 0.14, at: "from" },
  "accent-ink-hover": { l: 0.44, c: 0.14, at: "from" },
  "on-accent": { l: 1, c: 0, at: "grey" },
};

// Deep and rich: the gradient a dusky colour; the page a very dark tint of
// the colour beside it, and surfaces a touch lighter; text near white.
const DARK: Recipe = {
  stop: { l: 0.27, c: 0.06 },
  canvas: { l: 0.18, c: 0.026, at: "page" },
  "surface-1": { l: 0.205, c: 0.028, at: "page" },
  "surface-2": { l: 0.235, c: 0.03, at: "page" },
  "surface-3": { l: 0.265, c: 0.032, at: "page" },
  hairline: { l: 0.32, c: 0.032, at: "page" },
  "hairline-strong": { l: 0.38, c: 0.034, at: "page" },
  ink: { l: 0.97, c: 0.008, at: "from" },
  "ink-muted": { l: 0.87, c: 0.012, at: "from" },
  "ink-subtle": { l: 0.71, c: 0.016, at: "from" },
  "accent-ink": { l: 0.52, c: 0.13, at: "from" },
  "accent-ink-hover": { l: 0.6, c: 0.13, at: "from" },
  "on-accent": { l: 1, c: 0, at: "grey" },
};

const TOKENS = Object.keys(LIGHT).filter((t): t is Token => t !== "stop");

/** Every colour a gradient theme of these two hues sets. */
export function paletteOf(from: number, to: number, dark: boolean): Palette {
  const recipe = dark ? DARK : LIGHT;
  const hue = (at: HueAt) => (at === "to" ? to : at === "from" ? from : at === "page" ? hueBetween(from, to, PAGE_AT) : 0);
  const tokens = Object.fromEntries(TOKENS.map((token) => [token, { l: recipe[token].l, c: recipe[token].c, h: hue(recipe[token].at) }])) as Record<Token, Oklch>;
  return { tokens, stops: [{ ...recipe.stop, h: from }, { ...recipe.stop, h: to }] };
}

// The gradient runs from the top-left to the bottom-right, and the main
// area is to the right, under the title bar's later part, so the page
// takes its hue from there.
const PAGE_AT = 0.7;

/** The hue `t` of the way from one hue to another, the short way round the wheel. */
export function hueBetween(from: number, to: number, t: number): number {
  const turn = ((((to - from) % 360) + 540) % 360) - 180;
  return Math.round((((from + turn * t) % 360) + 360) % 360);
}

/** A colour as CSS. */
export function cssOf({ l, c, h }: Oklch): string {
  return `oklch(${l} ${c} ${h})`;
}

/** What a gradient theme sets on the page: its colours, and the gradient itself. */
export function varsOf(palette: Palette): Record<string, string> {
  const vars: Record<string, string> = Object.fromEntries(TOKENS.map((token) => [`--${token}`, cssOf(palette.tokens[token])]));
  vars["--app-gradient"] = `linear-gradient(135deg, ${cssOf(palette.stops[0])}, ${cssOf(palette.stops[1])})`;
  return vars;
}

/** The names of everything a gradient theme sets, to clear when another is chosen. */
export const THEME_VARS: readonly string[] = [...TOKENS.map((t) => `--${t}`), "--app-gradient"];

// OKLCH to sRGB (each 0 to 1), the way the browser shows it: through OKLab
// and linear light, then clipped to what a screen can show.
function linearRgb({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (v: number) => Math.min(1, Math.max(0, v));
  return [
    clip(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    clip(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    clip(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}

/** A colour as hex, "#rrggbb", for what takes no other kind (a window's background). */
export function hexOf(colour: Oklch): string {
  const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return `#${linearRgb(colour)
    .map((v) => Math.round(encode(v) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** How bright a colour is to the eye (WCAG's relative luminance), 0 to 1. */
export function luminance(colour: Oklch): number {
  const [r, g, b] = linearRgb(colour);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG's contrast ratio between two colours, 1 to 21. */
export function contrast(a: Oklch, b: Oklch): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
