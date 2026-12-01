import { ChevronRight } from "lucide-react";
import { Fragment } from "react";

export type Crumb = { label: string; onClick?: () => void };

// Where a page sits, in the top bar: "Garden › Planting › Buy seeds".
// Each step before the last is a link back to it. They take the bar's
// room (its empty part still drags the window), and only once it runs
// out are they cut short, each step before the last to under half.
export function Breadcrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <nav aria-label="Where you are" data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-0.5 self-stretch text-muted-foreground">
      {crumbs.map((crumb, i) => (
        <Fragment key={i}>
          {i > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0" />}
          {crumb.onClick ? (
            <button type="button" data-tap onClick={crumb.onClick} className="min-w-0 max-w-[45%] shrink truncate rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground">
              {crumb.label}
            </button>
          ) : (
            <span aria-current="page" className="min-w-0 truncate px-1.5 text-foreground">
              {crumb.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
