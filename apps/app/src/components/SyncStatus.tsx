import type { SyncStatus as Status } from "@regroup/core";
import { useSync } from "@/lib/sync";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

const label: Record<Status, string> = { offline: "Offline: saved on this device", connecting: "Connecting…", syncing: "Saving…", synced: "Up to date" };

// Whether this device is up to date with the others, and how many changes
// haven't been saved online yet. Working offline on purpose is in the
// account menu.
export function SyncStatus() {
  const { status } = useSync();
  const waiting = useStoreQuery(async (store) => (await store.outbox()).length, []);

  return (
    <div className="flex items-center justify-between gap-2 px-2 text-muted-foreground">
      <span className="flex items-center gap-1.5" aria-live="polite">
        <span
          className={cn(
            "size-2 rounded-full",
            status === "synced" ? "bg-[var(--success)]" : status === "offline" ? "bg-muted-foreground" : "bg-primary",
          )}
        />
        {label[status]}
        {waiting ? ` · ${waiting} not saved online yet` : ""}
      </span>
    </div>
  );
}
