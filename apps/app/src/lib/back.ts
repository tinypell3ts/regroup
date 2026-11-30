import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PluginListener } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";

// Android's Back closes whatever's open on top (the command menu, an
// open task or note, the sidebar), one at a time. With nothing open it does what
// it always does, and leaves the app: the listener is only registered
// while something is open, since registering it takes Back over entirely.

const isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
const open: (() => void)[] = [];
let listener: Promise<PluginListener> | undefined;

function sync(): void {
  if (open.length > 0 && !listener) {
    listener = onBackButtonPress(() => open[open.length - 1]?.());
    listener.catch((e: unknown) => {
      console.error("back button:", e);
      listener = undefined;
    });
  } else if (open.length === 0 && listener) {
    const stopping = listener;
    listener = undefined;
    void stopping.then((l) => l.unregister());
  }
}

/** While `active`, Android's Back runs `close` (if this is the latest thing opened) instead of leaving the app. */
export function useBackButton(active: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!isAndroid || !active) return;
    const entry = () => latest.current();
    open.push(entry);
    sync();
    return () => {
      const at = open.lastIndexOf(entry);
      if (at >= 0) open.splice(at, 1);
      sync();
    };
  }, [active]);
}
