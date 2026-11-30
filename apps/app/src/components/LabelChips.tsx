import type { Label } from "@tiny-planner/core";

// An item's labels, each a coloured dot and its name.
export function LabelChips({ labels }: { labels: readonly Label[] }) {
  if (labels.length === 0) return null;
  return (
    <span className="flex shrink-0 items-center gap-1">
      {labels.map((label) => (
        <span key={label.id} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
          {/* The colour chosen for the label: data, not a theme colour. */}
          <span className="size-2 rounded-full" style={{ background: label.color ?? undefined }} />
          {label.name}
        </span>
      ))}
    </span>
  );
}
