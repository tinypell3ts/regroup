import type { SyncClient, SyncStatus as Status } from "@regroup/core";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { onSyncStatus, startSync } from "@/lib/sync";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

const label: Record<Status, string> = { offline: "Offline: saved on this device", connecting: "Connecting…", syncing: "Saving…", synced: "Up to date" };

// Whether this device is in step with the others, how many changes are
// waiting to send, and a switch to go offline on purpose.
export function SyncStatus() {
  const [sync, setSync] = useState<SyncClient>();
  const [status, setStatus] = useState<Status>("offline");
  const waiting = useStoreQuery(async (store) => (await store.outbox()).length, []);

  useEffect(() => {
    startSync()
      .then((client) => {
        setSync(client);
        setStatus(client.status);
      })
      .catch((e: unknown) => console.error("sync:", e));
    return onSyncStatus(setStatus);
  }, []);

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
      <Button data-tap variant="ghost" size="sm" disabled={!sync} onClick={() => (status === "offline" ? sync?.start() : sync?.stop())}>
        {status === "offline" ? "Go online" : "Go offline"}
      </Button>
    </div>
  );
}
