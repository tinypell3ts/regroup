import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { useBackButton } from "@/lib/back";
import { onCommand } from "@/lib/commands";
import { cssOf, paletteOf, varsOf } from "@/lib/theme-colours";
import { BLACK, PRESETS, WHITE, showTheme, useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Choosing this device's theme: Black, White, a ready-made gradient, or
// your own two hues, each light or dark. The app changes as you pick, so
// what you see is what you get; Done just closes.
export function ThemePicker() {
  const [open, setOpen] = useState(false);
  const theme = useTheme();
  useBackButton(open, () => setOpen(false));
  useEffect(() => onCommand("theme", () => setOpen(true)), []);

  // The hues and lightness the sliders show: the gradient's, or the last picked.
  const [hues, setHues] = useState({ from: 300, to: 255 });
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (theme.kind !== "gradient") return;
    setHues({ from: theme.from, to: theme.to });
    setDark(theme.dark);
  }, [theme]);

  const gradient = (from: number, to: number, isDark = dark): Theme => ({ kind: "gradient", from, to, dark: isDark });
  const isPreset = theme.kind === "gradient" && PRESETS.some((p) => p.from === theme.from && p.to === theme.to);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogTitle>Theme</DialogTitle>
        <DialogDescription>How Regroup looks on this device. Your other devices keep their own.</DialogDescription>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-4 gap-3">
          <Swatch label="Black" picked={theme.kind === "black"} background={cssOf({ l: 0.13, c: 0, h: 0 })} onPick={() => showTheme(BLACK)} />
          <Swatch label="White" picked={theme.kind === "white"} background={cssOf({ l: 0.99, c: 0, h: 0 })} onPick={() => showTheme(WHITE)} />
          {PRESETS.map((preset) => (
            <Swatch
              key={preset.name}
              label={preset.name}
              picked={theme.kind === "gradient" && theme.from === preset.from && theme.to === preset.to}
              background={varsOf(paletteOf(preset.from, preset.to, dark))["--app-gradient"] ?? ""}
              onPick={() => showTheme(gradient(preset.from, preset.to))}
            />
          ))}
        </div>

        <div role="radiogroup" aria-label="Light or dark" className="flex w-fit rounded-lg bg-muted p-0.5">
          {(["Light", "Dark"] as const).map((name) => {
            const isDark = name === "Dark";
            return (
              <button
                key={name}
                type="button"
                role="radio"
                data-tap
                aria-checked={dark === isDark}
                onClick={() => {
                  setDark(isDark);
                  if (theme.kind === "gradient") showTheme(gradient(theme.from, theme.to, isDark));
                }}
                className={cn("rounded-md px-3 py-1", dark === isDark ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}
              >
                {name}
              </button>
            );
          })}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className={cn("mb-2 font-medium", theme.kind === "gradient" && !isPreset ? "text-foreground" : "text-muted-foreground")}>Your own</legend>
          <HueSlider label="First colour" hue={hues.from} dark={dark} onChange={(from) => showTheme(gradient(from, hues.to))} />
          <HueSlider label="Second colour" hue={hues.to} dark={dark} onChange={(to) => showTheme(gradient(hues.from, to))} />
        </fieldset>

        <DialogFooter>
          <Button data-tap onClick={() => setOpen(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type SwatchProps = { label: string; picked: boolean; background: string; onPick: () => void };

function Swatch({ label, picked, background, onPick }: SwatchProps) {
  return (
    <button type="button" role="radio" aria-checked={picked} onClick={onPick} className="flex flex-col items-center gap-1.5 rounded-lg p-1 text-xs hover:bg-muted">
      <span style={{ background }} className={cn("grid aspect-square w-full place-items-center rounded-full border", picked && "ring-2 ring-ring ring-offset-2 ring-offset-background")}>
        {picked && <Check aria-hidden className="size-4 text-foreground mix-blend-difference" />}
      </span>
      {label}
    </button>
  );
}

// Every hue, as the theme would make it, to slide along.
const HUE_STEPS = Array.from({ length: 13 }, (_, i) => i * 30);

function HueSlider({ label, hue, dark, onChange }: { label: string; hue: number; dark: boolean; onChange: (hue: number) => void }) {
  const track = `linear-gradient(to right, ${HUE_STEPS.map((h) => cssOf(paletteOf(h, h, dark).stops[0])).join(", ")})`;
  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="range"
        data-tap
        min={0}
        max={359}
        step={1}
        value={hue}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ background: track }}
        className="hue-slider h-6 w-full cursor-pointer appearance-none rounded-full border"
      />
    </label>
  );
}
