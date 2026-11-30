import { inLoops, isBlocked, wouldLoop, type Dependency, type Linkable, type Task } from "@regroup/core";
import { Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { cn } from "@/lib/utils";

/** Something that can wait on, or hold up, others of its kind. */
export type Linked = Readonly<{
  id: string;
  title: string;
  icon: ReactNode;
  finished: boolean;
  /** Where it is, when that's worth saying: another project, say. */
  place?: string | undefined;
}>;

type Props = {
  id: string;
  kind: Linkable;
  /** Everything of the kind, to pick from. */
  things: readonly Linked[];
  links: readonly Dependency[];
  tasks: ReadonlyMap<string, Task> | undefined;
  /** What they're called: "task" and "tasks", or "project" and "projects". */
  words: { one: string; many: string };
  onOpen: (id: string) => void;
};

// What something is waiting on, and what it's holding up, finish to start:
// one that's waiting can't start before what it waits on is due. Anything
// of the same kind in the space can be linked, except what would make a loop.
export function WaitingOn({ id, kind, things, links, tasks, words, onOpen }: Props) {
  const byId = new Map(things.map((t) => [t.id, t]));
  const blockers = links.filter((d) => d.blockedId === id).flatMap((d) => byId.get(d.blockerId) ?? []);
  const blocking = links.filter((d) => d.blockerId === id).flatMap((d) => byId.get(d.blockedId) ?? []);
  const blocked = tasks !== undefined && isBlocked(id, tasks, links);
  const looped = inLoops(links).has(id);
  const add = (blockerId: string, blockedId: string) => void change((store) => store.addDependency(blockerId, blockedId, kind));
  const remove = (blockerId: string, blockedId: string) => change((store) => store.removeDependency(blockerId, blockedId, kind));

  const list = (shown: readonly Linked[], removeIt: (other: Linked) => Promise<void>, removeLabel: (title: string) => string) =>
    shown.map((other) => (
      <li key={other.id} className="group flex min-h-8 items-center gap-2 rounded px-1 hover:bg-muted/40 pointer-coarse:min-h-12">
        <span className="shrink-0">{other.icon}</span>
        <button type="button" onClick={() => onOpen(other.id)} className={cn("min-w-0 flex-1 truncate text-left", other.finished && "text-muted-foreground")}>
          {other.title}
          {other.place && <span className="ml-2 text-muted-foreground">{other.place}</span>}
        </button>
        <button
          type="button"
          data-tap
          aria-label={removeLabel(other.title)}
          onClick={() => void removeIt(other)}
          className="grid size-6 place-items-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      </li>
    ));

  // What could be linked this way round: not this, not linked already, and not making a loop.
  const candidates = (as: "blocker" | "blocked") =>
    things.filter((other) => {
      if (other.id === id) return false;
      const [blocker, blockedId] = as === "blocker" ? [other.id, id] : [id, other.id];
      return !links.some((d) => d.blockerId === blocker && d.blockedId === blockedId) && !wouldLoop(links, blocker, blockedId);
    });

  return (
    <section aria-label="Dependencies" className="flex flex-col gap-3">
      {looped && (
        <p role="alert" className="text-destructive">
          These {words.many} are all waiting on each other, so none of them can start. Remove one to untangle them.
        </p>
      )}
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 font-medium">
          Waiting on
          {blocked && <span className="rounded bg-destructive/15 px-1.5 text-xs font-normal text-destructive">Waiting</span>}
        </h3>
        <ul className="flex flex-col">{list(blockers, (other) => remove(other.id, id), (title) => `Stop waiting on ${title}`)}</ul>
        <AddLink label="Add something it's waiting on" find={`Find a ${words.one}`} candidates={candidates("blocker")} onPick={(other) => add(other.id, id)} />
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">Holding up</h3>
        <ul className="flex flex-col">{list(blocking, (other) => remove(id, other.id), (title) => `Stop holding up ${title}`)}</ul>
        <AddLink label="Add something it's holding up" find={`Find a ${words.one}`} candidates={candidates("blocked")} onPick={(other) => add(id, other.id)} />
      </div>
    </section>
  );
}

type AddLinkProps = {
  label: string;
  find: string;
  candidates: readonly Linked[];
  onPick: (thing: Linked) => void;
};

// A searchable list of what can be linked.
function AddLink({ label, find, candidates, onPick }: AddLinkProps) {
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
          <CommandInput placeholder={find} />
          <CommandList>
            <CommandEmpty>Nothing else to add.</CommandEmpty>
            <CommandGroup>
              {candidates.map((other) => (
                <CommandItem
                  key={other.id}
                  value={`${other.title} ${other.place ?? ""} ${other.id}`}
                  onSelect={() => {
                    onPick(other);
                    setOpen(false);
                  }}
                >
                  {other.icon}
                  <span className="min-w-0 flex-1 truncate">{other.title}</span>
                  {other.place && <span className="shrink-0 truncate text-xs text-muted-foreground">{other.place}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
