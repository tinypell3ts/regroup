import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

// Swiping a row right with a finger: it follows the finger, and letting go
// far enough along does the row's action. A finger moving mostly up or
// down scrolls instead, and one starting at the screen's edge is left to
// the phone's own Back gesture. A mouse never swipes.

/** How far a finger moves before it counts as a swipe or a scroll. */
export const SWIPE_SLOP_PX = 10;
/** Starts this close to the screen's left edge are the phone's Back gesture. */
export const EDGE_PX = 24;

/** How soon after letting go a click still belongs to the swipe. */
const CLICK_AFTER_MS = 300;

export type Intent = "undecided" | "swipe" | "scroll";

/** What a finger that has moved dx across and dy down is doing; leftwards counts only for a row that swipes both ways. */
export function swipeIntent(dx: number, dy: number, both = false): Intent {
  if (Math.hypot(dx, dy) < SWIPE_SLOP_PX) return "undecided";
  return (dx > 0 || both) && Math.abs(dx) > Math.abs(dy) * 1.5 ? "swipe" : "scroll";
}

/** Letting go after swiping dx along a row this wide does its action: a third of the way, at least. */
export function swipeDone(dx: number, width: number): boolean {
  return width > 0 && dx >= width / 3;
}

type Swiping = { x0: number; y0: number; intent: Intent; width: number; pointerId: number };

/** A row's swipe, right (and left, if it has `onLeft`): how far it's moved, and the handlers to put on it. */
export function useSwipe(onSwipe: () => void, onLeft?: () => void) {
  const [dx, setDx] = useState(0);
  const swiping = useRef<Swiping>(undefined);
  // A swipe can end with a click on what's under the finger, straight
  // after letting go; that click isn't a tap. A later one is.
  const swipedAt = useRef(-Infinity);

  const end = (e: PointerEvent<HTMLElement>, letGo: boolean) => {
    const was = swiping.current;
    swiping.current = undefined;
    if (!was || was.pointerId !== e.pointerId) return;
    const moved = onLeft ? e.clientX - was.x0 : Math.max(0, e.clientX - was.x0);
    if (was.intent === "swipe") swipedAt.current = e.timeStamp;
    if (letGo && was.intent === "swipe" && moved > 0 && swipeDone(moved, was.width)) onSwipe();
    if (letGo && was.intent === "swipe" && moved < 0 && swipeDone(-moved, was.width)) onLeft?.();
    setDx(0);
  };

  return {
    dx,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType !== "touch" || e.clientX < EDGE_PX) return;
        swiping.current = { x0: e.clientX, y0: e.clientY, intent: "undecided", width: e.currentTarget.offsetWidth, pointerId: e.pointerId };
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const s = swiping.current;
        if (!s || s.pointerId !== e.pointerId || s.intent === "scroll") return;
        const moved = e.clientX - s.x0;
        if (s.intent === "undecided") {
          s.intent = swipeIntent(moved, e.clientY - s.y0, onLeft !== undefined);
          if (s.intent !== "swipe") return;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        setDx(onLeft ? moved : Math.max(0, moved));
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, true),
      onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, false),
      onClickCapture: (e: MouseEvent<HTMLElement>) => {
        if (e.timeStamp - swipedAt.current > CLICK_AFTER_MS) return;
        swipedAt.current = -Infinity;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
