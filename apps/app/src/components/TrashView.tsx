import { Circle, FolderKanban, Layers, RotateCcw, StickyNote } from "lucide-react";
import { DragSpace, TopBar } from "@/components/TopBar";
import { Button } from "@/components/ui/button";
import { change } from "@/lib/change";
import { ago } from "@/lib/time";
import { useStoreQuery } from "@/lib/use-store-query";

// Everything deleted in the last 30 days, most recent first, each with a
// way back; after that it's gone for good. A project comes back with its
// tasks and notes, a task with its steps, a note with its words and files.
export function TrashView() {
  const trash = useStoreQuery((store) => store.trash(), []) ?? [];

  return (
    <div className="flex flex-col">
      <TopBar>
        <h1 data-tauri-drag-region className="px-1.5 font-medium">
          Bin
        </h1>
        <span data-tauri-drag-region className="text-muted-foreground">Kept for 30 days</span>
        <DragSpace />
      </TopBar>
      <div className="mx-auto w-full max-w-3xl px-4 py-3">
        {trash.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">Nothing deleted in the last 30 days.</p>
        ) : (
          <ul className="flex flex-col">
            {trash.map((thing) => (
              <li key={thing.id} className="flex min-h-11 items-center gap-2.5 rounded-md px-2 py-1 hover:bg-muted/40">
                {thing.kind === "project" && thing.isArea ? (
                  <Layers aria-label="Area" className="size-4 shrink-0 text-muted-foreground" />
                ) : thing.kind === "project" ? (
                  <FolderKanban aria-label="Project" className="size-4 shrink-0 text-muted-foreground" />
                ) : thing.kind === "note" ? (
                  <StickyNote aria-label="Note" className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <Circle aria-label="Task" className="size-4 shrink-0 text-muted-foreground" />
                )}
                {/* Its name over where it was, as on What's on, so neither is cut short beside the other. */}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{thing.title || "Untitled"}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {thing.kind === "project" ? "With its tasks and notes" : thing.parentTitle ? `In ${thing.parentTitle}` : thing.projectTitle ? `In ${thing.projectTitle}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{ago(thing.deletedAt)}</span>
                <Button data-tap variant="ghost" size="sm" onClick={() => void change((store) => store.restore(thing.kind, thing.id))}>
                  <RotateCcw />
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
