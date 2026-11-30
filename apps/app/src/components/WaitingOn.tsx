import { inLoops, isBlocked, wouldLoop, type Dependency, type Linkable, type Task } from "@regroup/core";
import { AddLink, LinkedList, type Linked } from "@/components/Links";
import { change } from "@/lib/change";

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
        <LinkedList shown={blockers} onOpen={onOpen} onRemove={(other) => void remove(other.id, id)} removeLabel={(title) => `Stop waiting on ${title}`} />
        <AddLink label="Add something it's waiting on" find={`Find a ${words.one}`} candidates={candidates("blocker")} onPick={(other) => add(other.id, id)} />
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">Holding up</h3>
        <LinkedList shown={blocking} onOpen={onOpen} onRemove={(other) => void remove(id, other.id)} removeLabel={(title) => `Stop holding up ${title}`} />
        <AddLink label="Add something it's holding up" find={`Find a ${words.one}`} candidates={candidates("blocked")} onPick={(other) => add(id, other.id)} />
      </div>
    </section>
  );
}
