import { inLoops, isBlocked, isFinished, wouldLoop, type Item } from "@regroup/core";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { ItemStatusIcon } from "@/components/ItemStatus";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Props = { item: Item; onOpen: (id: string) => void };

// What a task is waiting on, and what it's holding up,
// finish to start: a blocked item can't start before its blocker is due.
// Any item in the space can be linked, except one that would make a loop.
export function Dependencies({ item, onOpen }: Props) {
  const links = useStoreQuery((store) => store.itemDependencies(), []) ?? [];
  const tasks = useStoreQuery((store) => store.itemTasks(), []);
  const items = useStoreQuery((store) => store.items(), []) ?? [];
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const projectTitle = new Map(projects.map((p) => [p.id, p.title ?? "Untitled project"]));

  const blockers = links.filter((d) => d.blockedId === item.id).flatMap((d) => byId.get(d.blockerId) ?? []);
  const blocking = links.filter((d) => d.blockerId === item.id).flatMap((d) => byId.get(d.blockedId) ?? []);
  const blocked = tasks !== undefined && isBlocked(item.id, tasks, links);
  const looped = inLoops(links).has(item.id);
  // Where an item is, when it isn't in this one's project.
  const elsewhere = (other: Item) =>
    other.projectId === item.projectId ? undefined : other.projectId ? projectTitle.get(other.projectId) : "No project";

  const list = (shown: readonly Item[], remove: (other: Item) => Promise<void>, removeLabel: (title: string) => string) =>
    shown.map((other) => (
      <li key={other.id} className="group flex min-h-8 items-center gap-2 rounded px-1 hover:bg-muted/40 pointer-coarse:min-h-12">
        <ItemStatusIcon status={other.status} className="shrink-0" />
        <button type="button" onClick={() => onOpen(other.id)} className={cn("min-w-0 flex-1 truncate text-left", isFinished(other.status) && "text-muted-foreground")}>
          {other.title || "Untitled"}
          {elsewhere(other) && <span className="ml-2 text-muted-foreground">{elsewhere(other)}</span>}
        </button>
        <button
          type="button"
          data-tap
          aria-label={removeLabel(other.title || "this task")}
          onClick={() => void remove(other)}
          className="grid size-6 place-items-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      </li>
    ));

  // Items that could be linked this way round: not this one, not linked already, and not making a loop.
  const candidates = (as: "blocker" | "blocked") =>
    items.filter((other) => {
      if (other.id === item.id) return false;
      const [blocker, blockedId] = as === "blocker" ? [other.id, item.id] : [item.id, other.id];
      return !links.some((d) => d.blockerId === blocker && d.blockedId === blockedId) && !wouldLoop(links, blocker, blockedId);
    });

  return (
    <section aria-label="Dependencies" className="flex flex-col gap-3">
      {looped && (
        <p role="alert" className="text-destructive">
          These tasks are all waiting on each other, so none of them can start. Remove one to untangle them.
        </p>
      )}
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 font-medium">
          Waiting on
          {blocked && <span className="rounded bg-destructive/15 px-1.5 text-xs font-normal text-destructive">Waiting</span>}
        </h3>
        <ul className="flex flex-col">{list(blockers, (other) => storeRemove(other.id, item.id), (title) => `Stop waiting on ${title}`)}</ul>
        <AddLink
          label="Add something it's waiting on"
          candidates={candidates("blocker")}
          elsewhere={elsewhere}
          onPick={(other) => void change((store) => store.addDependency(other.id, item.id))}
        />
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">Holding up</h3>
        <ul className="flex flex-col">{list(blocking, (other) => storeRemove(item.id, other.id), (title) => `Stop holding up ${title}`)}</ul>
        <AddLink
          label="Add something it's holding up"
          candidates={candidates("blocked")}
          elsewhere={elsewhere}
          onPick={(other) => void change((store) => store.addDependency(item.id, other.id))}
        />
      </div>
    </section>
  );
}

function storeRemove(blockerId: string, blockedId: string): Promise<void> {
  return change((store) => store.removeDependency(blockerId, blockedId));
}

type AddLinkProps = {
  label: string;
  candidates: readonly Item[];
  elsewhere: (item: Item) => string | undefined;
  onPick: (item: Item) => void;
};

// A searchable list of the items that can be linked.
function AddLink({ label, candidates, elsewhere, onPick }: AddLinkProps) {
  const [open, setOpen] = useState(false);
  useBackButton(open, () => setOpen(false));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger data-tap className="flex h-7 items-center gap-2 self-start rounded px-1 text-muted-foreground hover:bg-muted hover:text-foreground">
        <Plus className="size-4" />
        {label}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Find a task" />
          <CommandList>
            <CommandEmpty>Nothing else to add.</CommandEmpty>
            <CommandGroup>
              {candidates.map((other) => (
                <CommandItem
                  key={other.id}
                  value={`${other.title ?? ""} ${elsewhere(other) ?? ""} ${other.id}`}
                  onSelect={() => {
                    onPick(other);
                    setOpen(false);
                  }}
                >
                  <ItemStatusIcon status={other.status} />
                  <span className="min-w-0 flex-1 truncate">{other.title || "Untitled"}</span>
                  {elsewhere(other) && <span className="shrink-0 truncate text-xs text-muted-foreground">{elsewhere(other)}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
