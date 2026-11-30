import { ChevronRight } from "lucide-react";
import { Fragment } from "react";

export type Crumb = { label: string; onClick?: () => void };

// Where a page sits, in the top bar: "Garden › Planting › Buy seeds".
// Each step before the last is a link back to it, kept short on a
// narrow screen so the page you're on keeps most of the room.
export function Breadcrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <nav aria-label="Where you are" className="flex min-w-0 items-center gap-0.5 text-muted-foreground">
      {crumbs.map((crumb, i) => (
        <Fragment key={i}>
          {i > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0" />}
          {crumb.onClick ? (
            <button type="button" data-tap onClick={crumb.onClick} className="max-w-[30%] shrink-0 truncate rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground">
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
