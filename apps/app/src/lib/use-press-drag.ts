import { useEffect, useRef, useState, type PointerEvent } from "react";

// Dragging with a mouse or a finger, the way the app's lists do it: a mouse
// drags once it moves a little; a finger has to rest a moment first, so a
// quick touch still taps and a moving finger still scrolls. A press that
// never became a drag is a tap. Escape lets go of a drag without dropping it.

const HOLD_MS = 350;
const SLOP_PX = 4;
const FINGER_SLOP_PX = 8;

export type PressDrag<T> = Readonly<{ data: T; dx: number; dy: number; x: number; y: number; started: boolean }>;

type Pressed<T> = PressDrag<T> & { x0: number; y0: number; pointerId: number };

type Options<T> = {
  /** Let go after dragging. */
  onDrop: (drag: PressDrag<T>) => void;
  /** Let go without having dragged. */
  onTap: (data: T) => void;
};

export function usePressDrag<T>({ onDrop, onTap }: Options<T>) {
  const [pressed, setPressed] = useState<Pressed<T>>();
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!pressed?.started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPressed(undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pressed?.started]);

  const cancel = () => {
    clearTimeout(hold.current);
    setPressed(undefined);
  };

  /** The pointerdown handler for something that drags with `data`. */
  const begin = (data: T) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setPressed({ data, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: 0, dy: 0, started: false, pointerId: e.pointerId });
    if (e.pointerType === "touch") hold.current = setTimeout(() => setPressed((p) => p && { ...p, started: true }), HOLD_MS);
  };

  const handlers = {
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!pressed || e.pointerId !== pressed.pointerId) return;
      const dx = e.clientX - pressed.x0;
      const dy = e.clientY - pressed.y0;
      if (!pressed.started) {
        if (e.pointerType === "touch") {
          // Moving before the hold is up isn't a drag.
          if (Math.hypot(dx, dy) > FINGER_SLOP_PX) cancel();
          return;
        }
        if (Math.hypot(dx, dy) < SLOP_PX) return;
      }
      setPressed({ ...pressed, started: true, dx, dy, x: e.clientX, y: e.clientY });
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      clearTimeout(hold.current);
      if (!pressed || e.pointerId !== pressed.pointerId) return;
      setPressed(undefined);
      if (pressed.started) onDrop(pressed);
      else onTap(pressed.data);
    },
    onPointerCancel: cancel,
  };

  return { drag: pressed, begin, handlers };
}
