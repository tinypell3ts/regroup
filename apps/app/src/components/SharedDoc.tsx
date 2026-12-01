import { lazy, Suspense, type ComponentProps } from "react";
import { loadEditor } from "@/lib/later";
import { cn } from "@/lib/utils";

const Editor = lazy(() => loadEditor().then((m) => ({ default: m.SharedDocEditor })));

// A document's words, edited together (SharedDocEditor). The editor loads
// apart from the rest of the app, so opening the app doesn't wait for it;
// until it's there, its space is kept so nothing below it jumps.
export function SharedDoc(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={<div className={cn("min-h-12", props.className)} />}>
      <Editor {...props} />
    </Suspense>
  );
}
