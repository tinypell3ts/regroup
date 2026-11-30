import { ZOOMS, barOf, dayX, isFinished, localToday, mondays, months, startOf, visibleRange, type Item, type Task, type Zoom } from "@regroup/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { Button } from "@/components/ui/button";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = { projectId: string; openId: string | undefined; onOpen: (id: string) => void };

const ROW = "h-10 pointer-coarse:h-12";
const ZOOM_KEY = "regroup.timelineZoom";
const ZOOM_NAMES: Record<Zoom, string> = { weeks: "Weeks", months: "Months", quarters: "Quarters" };

export function taskOf(item: Item): Task {
  return { id: item.id, startDate: item.startDate, dueDate: item.dueDate, isMilestone: item.isMilestone, finished: isFinished(item.status) };
}

// A project's items on a timeline: a bar from each one's start to its due
// date (a diamond for a milestone), today marked, the months and weeks
// along the top. Items without dates are listed underneath.
export function ProjectTimeline({ projectId, openId, onOpen }: Props) {
  const items = useStoreQuery((store) => store.projectItems(projectId), [projectId]) ?? [];
  const [zoom, setZoom] = useState<Zoom>(savedZoom);
  const scroller = useRef<HTMLDivElement>(null);
  const today = localToday();
  const dayWidth = ZOOMS[zoom];

  const scheduled = items.filter((item) => startOf(taskOf(item)) !== null);
  const unscheduled = items.filter((item) => startOf(taskOf(item)) === null);
  // Earliest first, as on any timeline; items that start together keep the list's order.
  const rows = [...scheduled].sort((a, b) => (startKey(a) < startKey(b) ? -1 : startKey(a) > startKey(b) ? 1 : 0));
  const { from, to } = visibleRange(
    items.flatMap((i) => [i.startDate, i.dueDate]),
    today,
  );
  const width = dayX(to, from, dayWidth) + dayWidth;

  // Opens on today, a week or so in from the left.
  const scrollToToday = () => scroller.current?.scrollTo({ left: Math.max(0, dayX(today, from, dayWidth) - 7 * dayWidth) });
  useLayoutEffect(scrollToToday, [zoom, projectId, from]);
  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_KEY, zoom);
    } catch {
      // Storage can be unavailable; the zoom just isn't remembered.
    }
  }, [zoom]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1 px-4">
        <div role="radiogroup" aria-label="Zoom" className="flex rounded-md border p-0.5">
          {(Object.keys(ZOOMS) as Zoom[]).map((z) => (
            <button
              key={z}
              type="button"
              role="radio"
              data-tap
              aria-checked={zoom === z}
              onClick={() => setZoom(z)}
              className={cn("rounded px-2 py-0.5", zoom === z ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {ZOOM_NAMES[z]}
            </button>
          ))}
        </div>
        <Button data-tap variant="ghost" size="sm" onClick={scrollToToday}>
          Today
        </Button>
      </div>

      <div className="flex border-y">
        {/* Names, beside the rows they label. */}
        <div className="w-44 shrink-0 border-r pointer-coarse:w-32">
          <div className="h-12 border-b" />
          {rows.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className={cn("flex w-full items-center gap-2 truncate px-3 text-left hover:bg-muted/40", ROW, item.id === openId && "bg-muted/60")}
            >
              <ItemStatusIcon status={item.status} />
              <span className="truncate">{item.title || "Untitled"}</span>
            </button>
          ))}
        </div>

        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
          <div className="relative" style={{ width }}>
            <div className="sticky top-0 h-12 border-b text-xs text-muted-foreground">
              {months(from, to).map((m) => (
                <div key={m.month} className="absolute top-0 h-6 border-l leading-6" style={{ left: dayX(m.firstDay, from, dayWidth), width: m.days * dayWidth }}>
                  {/* The name stays in view while any of the month is. */}
                  <span className="sticky left-0 block w-fit truncate px-2">{monthName(m.month, today)}</span>
                </div>
              ))}
              {zoom !== "quarters" &&
                mondays(from, to).map((monday) => (
                  <div key={monday} className="absolute top-6 h-6 border-l px-1 leading-6" style={{ left: dayX(monday, from, dayWidth) }}>
                    {Number(monday.slice(8))}
                  </div>
                ))}
            </div>
            {/* Week lines down the rows, and today. */}
            {mondays(from, to).map((monday) => (
              <div key={monday} aria-hidden className="absolute top-12 bottom-0 border-l border-border/40" style={{ left: dayX(monday, from, dayWidth) }} />
            ))}
            <div
              aria-hidden
              className="absolute top-0 bottom-0 z-10 w-px bg-primary"
              style={{ left: dayX(today, from, dayWidth) + dayWidth / 2 }}
              title="Today"
            />
            {rows.map((item) => {
              const bar = barOf(taskOf(item), from, dayWidth);
              return (
                <div key={item.id} className={cn("relative", ROW)}>
                  {bar && <TimelineBar item={item} bar={bar} open={item.id === openId} onOpen={() => onOpen(item.id)} />}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {unscheduled.length > 0 && (
        <section aria-label="Unscheduled" className="flex flex-col gap-1 px-4">
          <h3 className="font-medium text-muted-foreground">Unscheduled</h3>
          {unscheduled.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className={cn("flex items-center gap-2 rounded px-2 text-left hover:bg-muted/40", ROW, item.id === openId && "bg-muted/60")}
            >
              <ItemStatusIcon status={item.status} />
              <span className="truncate">{item.title || "Untitled"}</span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}

type BarProps = { item: Item; bar: { x: number; width: number; milestone: boolean }; open: boolean; onOpen: () => void };

// One item's bar: coloured by how far along it is, its title inside if it
// fits and beside it if not. A milestone is a diamond on its day.
function TimelineBar({ item, bar, open, onOpen }: BarProps) {
  const label = item.title || "Untitled";
  if (bar.milestone) {
    return (
      <button
        type="button"
        aria-label={`${label}, milestone`}
        onClick={onOpen}
        className="absolute top-1/2 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap"
        style={{ left: bar.x + bar.width / 2 - 7 }}
      >
        <span className={cn("size-3.5 rotate-45 rounded-[2px] bg-primary", open && "ring-2 ring-ring", isFinished(item.status) && "opacity-50")} />
        <span className="text-xs">{label}</span>
      </button>
    );
  }
  const roomy = bar.width >= 96;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      className={cn(
        "absolute top-1/2 flex h-6 -translate-y-1/2 items-center rounded-md px-2 text-xs whitespace-nowrap",
        barColour(item.status),
        open && "ring-2 ring-ring",
      )}
      style={{ left: bar.x, width: bar.width }}
    >
      {roomy ? <span className="truncate">{label}</span> : <span className="absolute left-full ml-2 text-foreground">{label}</span>}
    </button>
  );
}

function barColour(status: string | null): string {
  if (status === "in_progress") return "bg-primary/80 text-primary-foreground";
  if (isFinished(status)) return "bg-muted text-muted-foreground line-through";
  return "bg-muted-foreground/40 text-foreground";
}

// Sorting rows: by the day each starts, then title.
function startKey(item: Item): string {
  return `${item.isMilestone ? item.dueDate : (item.startDate ?? item.dueDate)} ${item.title ?? ""}`;
}

function monthName(month: string, today: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const sameYear = month.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", { month: "long", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function savedZoom(): Zoom {
  try {
    const saved = localStorage.getItem(ZOOM_KEY);
    return saved === "weeks" || saved === "months" || saved === "quarters" ? saved : "months";
  } catch {
    return "months";
  }
}
