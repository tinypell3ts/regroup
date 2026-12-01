import { ZOOMS, arrowPath, barOf, conflicts, dayAt, dayX, localToday, mondays, months, resolveConflicts, startOf, visibleRange, type Dependency, type Move, type Task, type Zoom } from "@regroup/core";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TimelineBar } from "@/components/TimelineBar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Segments } from "@/components/Segments";
import { formatShortDay } from "@/lib/day";
import { isTouchOnly } from "@/lib/pointer";
import { usePressDrag } from "@/lib/use-press-drag";
import { cn } from "@/lib/utils";

/** One row: a task or a project, with what the timeline needs to draw it. */
export type TimelineRow = Readonly<{
  id: string;
  title: string;
  task: Task;
  /** How far along it is, for its bar's colour. */
  tone: "not-started" | "doing" | "done";
  icon: ReactNode;
}>;

type Props = {
  rows: readonly TimelineRow[];
  /** What waits on what among them, and every task of the kind, since what something waits on can be elsewhere. */
  links: readonly Dependency[];
  allTasks: ReadonlyMap<string, Task>;
  /** What the rows are called: "task" and "tasks", or "project" and "projects". */
  words: { one: string; many: string };
  openId: string | undefined;
  onOpen: (id: string) => void;
  /** Saves a row's new dates. */
  onDates: (id: string, dates: { startDate: string | null; dueDate: string | null }) => void;
  /** Saves the moves that fix every conflict, together. */
  onMoves: (moves: readonly Move[]) => void;
  /** Scrolls back to today when this changes, as when another project opens. */
  resetKey: string;
};

const ROW = "h-10 pointer-coarse:h-12";
const ZOOM_KEY = "regroup.timelineZoom";
const ZOOM_NAMES: Record<Zoom, string> = { weeks: "Weeks", months: "Months", quarters: "Year" };

// Tasks or projects on a timeline: a bar from each one's start to its due
// date (a diamond for a key date), today marked, the months and weeks
// along the top, arrows from each to what waits on it. Those without dates
// are listed underneath, to drag onto a day.
export function Timeline({ rows: all, links, allTasks, words, openId, onOpen, onDates, onMoves, resetKey }: Props) {
  const [zoom, setZoom] = useState<Zoom>(savedZoom);
  const scroller = useRef<HTMLDivElement>(null);
  const today = localToday();
  const dayWidth = ZOOMS[zoom];

  const scheduled = all.filter((row) => startOf(row.task) !== null);
  const unscheduled = all.filter((row) => startOf(row.task) === null);
  // Earliest first, as on any timeline; rows that start together keep their order.
  const rows = [...scheduled].sort((a, b) => (startKey(a) < startKey(b) ? -1 : startKey(a) > startKey(b) ? 1 : 0));
  const clashes = conflicts(allTasks, links);
  const clashing = new Set(clashes.flatMap((c) => [c.blockerId, c.blockedId]));
  const clashingLink = new Set(clashes.map((c) => `${c.blockerId}>${c.blockedId}`));
  const shift = () => onMoves(resolveConflicts(allTasks, links));
  // Rows are sized in rem, which zoom and the phone's text size change, so the arrows measure them.
  const rowsBox = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(40);
  useLayoutEffect(() => {
    const first = rowsBox.current?.querySelector("[data-row]");
    if (first instanceof HTMLElement && first.offsetHeight > 0) setRowHeight(first.offsetHeight);
  });
  const { from, to } = visibleRange(
    all.flatMap((row) => [row.task.startDate, row.task.dueDate]),
    today,
  );
  const width = dayX(to, from, dayWidth) + dayWidth;

  // Dragging one without dates onto the timeline gives it that day.
  const dayUnder = (x: number, y: number): string | undefined => {
    const area = scroller.current?.getBoundingClientRect();
    if (!area || !scroller.current || x < area.left || x > area.right || y < area.top || y > area.bottom) return undefined;
    return dayAt(x - area.left + scroller.current.scrollLeft, from, dayWidth);
  };
  const scheduling = usePressDrag<string>({
    onTap: onOpen,
    onDrop: (drag) => {
      const day = dayUnder(drag.x, drag.y);
      if (day) onDates(drag.data, { startDate: day, dueDate: day });
    },
  });
  const dropDay = scheduling.drag?.started ? dayUnder(scheduling.drag.x, scheduling.drag.y) : undefined;

  // Opens on today, a week or so in from the left, or a quarter of the way
  // across on a screen too narrow for a week before it. In braces, so it
  // returns nothing: newer web views return a promise from scrollTo, and
  // React would call whatever the effect returns as its clean-up.
  const scrollToToday = (): void => {
    const before = Math.min(7 * dayWidth, (scroller.current?.clientWidth ?? 0) / 4);
    scroller.current?.scrollTo({ left: Math.max(0, dayX(today, from, dayWidth) - before) });
  };
  useLayoutEffect(scrollToToday, [zoom, resetKey, from]);
  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_KEY, zoom);
    } catch {
      // Storage can be unavailable; the zoom just isn't remembered.
    }
  }, [zoom]);

  return (
    <Tabs value={zoom} onValueChange={(z) => setZoom(z === "weeks" || z === "quarters" ? z : "months")} className="gap-2">
      <div className="flex flex-wrap items-center gap-1 px-4">
        <Segments label="Zoom" options={(Object.keys(ZOOMS) as Zoom[]).map((z) => ({ value: z, label: ZOOM_NAMES[z] }))} />
        <Button data-tap variant="ghost" size="sm" onClick={scrollToToday}>
          Today
        </Button>
        {clashes.length > 0 && (
          <>
            <span className="ml-auto text-destructive">
              {clashes.length === 1
                ? `1 ${words.one} starts before the thing it's waiting on is finished`
                : `${clashes.length} ${words.many} start before the things they're waiting on are finished`}
            </span>
            <Button data-tap variant="destructive" size="sm" onClick={shift}>
              Move later {words.many} back
            </Button>
          </>
        )}
      </div>

      <TabsContent value={zoom} asChild className="text-base">
        <div className="flex border-y">
          {/* Names, beside the rows they label. */}
          <div className="w-44 shrink-0 border-r pointer-coarse:w-32">
            <div className="h-12 border-b" />
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => onOpen(row.id)}
                className={cn("flex w-full items-center gap-2 truncate px-3 text-left hover:bg-muted/40", ROW, row.id === openId && "bg-muted/60")}
              >
                {row.icon}
                {/* Two lines in the narrower column of a phone, rather than a few letters. */}
                <span className="truncate pointer-coarse:line-clamp-2 pointer-coarse:text-xs pointer-coarse:leading-tight pointer-coarse:whitespace-normal">{row.title}</span>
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
              {/* Room to drop onto, while nothing has a date. */}
              <div ref={rowsBox} className={cn("relative", rows.length === 0 && "h-20")}>
                {/* Under the bars, so they cover the arrows' ends. */}
                <Arrows rows={rows} links={links} from={from} dayWidth={dayWidth} rowHeight={rowHeight} clashing={clashingLink} width={width} />
                {rows.map((row) => (
                  <div key={row.id} data-row className={cn("relative", ROW)}>
                    <TimelineBar
                      row={row}
                      from={from}
                      dayWidth={dayWidth}
                      open={row.id === openId}
                      conflict={clashing.has(row.id)}
                      onOpen={() => onOpen(row.id)}
                      onDates={(dates) => onDates(row.id, dates)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </TabsContent>

      {unscheduled.length > 0 && (
        <section aria-label="No date yet" className="flex flex-col gap-1 px-4">
          <h3 className="font-medium text-muted-foreground">No date yet</h3>
          <p className="text-muted-foreground">{isTouchOnly ? "Press and hold one, then drag it onto a day." : "Drag one onto a day to schedule it."}</p>
          {unscheduled.map((row) => (
            <button
              key={row.id}
              type="button"
              onPointerDown={scheduling.begin(row.id)}
              {...scheduling.handlers}
              className={cn(
                "flex touch-none items-center gap-2 rounded px-2 text-left select-none hover:bg-muted/40",
                ROW,
                row.id === openId && "bg-muted/60",
                scheduling.drag?.started && scheduling.drag.data === row.id && "opacity-40",
              )}
            >
              {row.icon}
              <span className="truncate">{row.title}</span>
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
          {all.find((row) => row.id === scheduling.drag?.data)?.title}
          <span className="text-muted-foreground">{dropDay ? formatShortDay(dropDay, today) : "Drop it on a day"}</span>
        </div>
      )}
    </Tabs>
  );
}

type ArrowsProps = {
  rows: readonly TimelineRow[];
  links: readonly Dependency[];
  from: string;
  dayWidth: number;
  rowHeight: number;
  clashing: ReadonlySet<string>;
  width: number;
};

// An arrow from each row to what waits on it, among the rows shown; red
// where the one waiting starts before the other is due. A link to
// something not shown (a task in another project) shows when opened.
function Arrows({ rows, links, from, dayWidth, rowHeight, clashing, width }: ArrowsProps) {
  const placed = new Map(
    rows.flatMap((row, index) => {
      const bar = barOf(row.task, from, dayWidth);
      return bar ? [[row.id, { bar, row: index }] as const] : [];
    }),
  );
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
function startKey(row: TimelineRow): string {
  return `${startOf(row.task) ?? ""} ${row.title}`;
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
