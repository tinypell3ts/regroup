import { ZOOMS, arrowPath, barOf, conflicts, dayAt, dayX, localToday, resolveConflicts, type Dependency, type Task, mondays, months, startOf, taskOf, visibleRange, type Item, type Zoom } from "@regroup/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { TimelineBar } from "@/components/TimelineBar";
import { Button } from "@/components/ui/button";
import { change } from "@/lib/change";
import { formatShortDay } from "@/lib/day";
import { usePressDrag } from "@/lib/use-press-drag";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = { projectId: string; openId: string | undefined; onOpen: (id: string) => void };

const ROW = "h-10 pointer-coarse:h-12";
const ZOOM_KEY = "regroup.timelineZoom";
const ZOOM_NAMES: Record<Zoom, string> = { weeks: "Weeks", months: "Months", quarters: "Quarters" };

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
  // Dependencies between the items shown, and every item's dates, since
  // what something waits on can be in another project.
  const links = useStoreQuery((store) => store.itemDependencies(), []) ?? [];
  const allTasks = useStoreQuery((store) => store.itemTasks(), []) ?? new Map<string, Task>();
  const clashes = conflicts(allTasks, links);
  const clashing = new Set(clashes.flatMap((c) => [c.blockerId, c.blockedId]));
  const clashingLink = new Set(clashes.map((c) => `${c.blockerId}>${c.blockedId}`));
  const shift = () => void change(async (store) => {
    for (const move of resolveConflicts(allTasks, links)) await store.edit("item", move.id, { start_date: move.startDate, due_date: move.dueDate });
  });
  // Rows are sized in rem, which zoom and the phone's text size change, so the arrows measure them.
  const rowsBox = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(40);
  useLayoutEffect(() => {
    const first = rowsBox.current?.querySelector("[data-row]");
    if (first instanceof HTMLElement && first.offsetHeight > 0) setRowHeight(first.offsetHeight);
  });
  const { from, to } = visibleRange(
    items.flatMap((i) => [i.startDate, i.dueDate]),
    today,
  );
  const width = dayX(to, from, dayWidth) + dayWidth;

  // Dragging an unscheduled item onto the timeline gives it that day.
  const dayUnder = (x: number, y: number): string | undefined => {
    const area = scroller.current?.getBoundingClientRect();
    if (!area || !scroller.current || x < area.left || x > area.right || y < area.top || y > area.bottom) return undefined;
    return dayAt(x - area.left + scroller.current.scrollLeft, from, dayWidth);
  };
  const scheduling = usePressDrag<string>({
    onTap: onOpen,
    onDrop: (drag) => {
      const day = dayUnder(drag.x, drag.y);
      if (day) void change((store) => store.edit("item", drag.data, { start_date: day, due_date: day }));
    },
  });
  const dropDay = scheduling.drag?.started ? dayUnder(scheduling.drag.x, scheduling.drag.y) : undefined;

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
        {clashes.length > 0 && (
          <>
            <span className="ml-auto text-destructive">
              {clashes.length === 1 ? "1 task starts before the thing it's waiting on is finished" : `${clashes.length} tasks start before the things they're waiting on are finished`}
            </span>
            <Button data-tap variant="destructive" size="sm" onClick={shift}>
              Move later tasks back
            </Button>
          </>
        )}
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
            <div ref={rowsBox} className="relative">
              {/* Under the bars, so they cover the arrows' ends. */}
              <Arrows rows={rows} links={links} from={from} dayWidth={dayWidth} rowHeight={rowHeight} clashing={clashingLink} width={width} />
              {rows.map((item) => (
                <div key={item.id} data-row className={cn("relative", ROW)}>
                  <TimelineBar
                    item={item}
                    from={from}
                    dayWidth={dayWidth}
                    open={item.id === openId}
                    conflict={clashing.has(item.id)}
                    onOpen={() => onOpen(item.id)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {unscheduled.length > 0 && (
        <section aria-label="Unscheduled" className="flex flex-col gap-1 px-4">
          <h3 className="font-medium text-muted-foreground">Unscheduled</h3>
          <p className="text-muted-foreground">Drag one onto the timeline to give it a day.</p>
          {unscheduled.map((item) => (
            <button
              key={item.id}
              type="button"
              onPointerDown={scheduling.begin(item.id)}
              {...scheduling.handlers}
              className={cn(
                "flex touch-none items-center gap-2 rounded px-2 text-left select-none hover:bg-muted/40",
                ROW,
                item.id === openId && "bg-muted/60",
                scheduling.drag?.started && scheduling.drag.data === item.id && "opacity-40",
              )}
            >
              <ItemStatusIcon status={item.status} />
              <span className="truncate">{item.title || "Untitled"}</span>
            </button>
          ))}
        </section>
      )}

      {/* What's being dragged, following the pointer, with the day it would get. */}
      {scheduling.drag?.started && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-full items-center gap-2 rounded-md border bg-popover px-2 py-1 text-xs shadow-md"
          style={{ left: scheduling.drag.x, top: scheduling.drag.y - 8 }}
        >
          {items.find((i) => i.id === scheduling.drag?.data)?.title || "Untitled"}
          <span className="text-muted-foreground">{dropDay ? formatShortDay(dropDay, today) : "Drop on the timeline"}</span>
        </div>
      )}
    </div>
  );
}

type ArrowsProps = {
  rows: readonly Item[];
  links: readonly Dependency[];
  from: string;
  dayWidth: number;
  rowHeight: number;
  clashing: ReadonlySet<string>;
  width: number;
};

// An arrow from each item to what waits on it, among the items shown; red
// where the one waiting starts before the other is due. A link to an item
// in another project shows in the panel, not here.
function Arrows({ rows, links, from, dayWidth, rowHeight, clashing, width }: ArrowsProps) {
  const placed = new Map(rows.flatMap((item, row) => {
    const bar = barOf(taskOf(item), from, dayWidth);
    return bar ? [[item.id, { bar, row }] as const] : [];
  }));
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-visible" width={width} height={rows.length * rowHeight}>
      {links.map((link) => {
        const a = placed.get(link.blockerId);
        const b = placed.get(link.blockedId);
        if (!a || !b) return null;
        const { line, head } = arrowPath(a, b, rowHeight);
        const red = clashing.has(`${link.blockerId}>${link.blockedId}`);
        return (
          <g key={`${link.blockerId}>${link.blockedId}`} className={red ? "stroke-destructive" : "stroke-muted-foreground/70"} fill="none" strokeWidth={1.5}>
            <path d={line} />
            <path d={head} />
          </g>
        );
      })}
    </svg>
  );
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
