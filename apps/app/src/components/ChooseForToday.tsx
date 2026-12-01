import { leftoverDayName, todayChoices, type Item, type Leftovers, type Project, type Suggestion, type TodayPick } from "@regroup/core";
import { Check, Circle, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePeopleHere } from "@/lib/account";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { formatRowDay } from "@/lib/day";
import { projectName } from "@/lib/project-name";
import { setToday, usePickedToday } from "@/lib/today";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onClose: () => void;
  tasks: readonly Item[];
  projects: readonly Project[];
  picks: readonly TodayPick[];
  today: string;
  /** Opened from "from yesterday": any of these left unticked are let go on closing. */
  leftovers: Leftovers<Item> | undefined;
};

// Choose for today: everything you could do today, in one place, so the
// morning's choosing is a minute rather than a trip through every area and
// project. Suggestions first, then each area's and project's tasks; a tap
// picks one (or takes it off), straight away. The whole screen on a
// phone, a panel on the Mac: ↑ and ↓ move, Space ticks, Enter closes.
export function ChooseForToday({ open, onClose, tasks, projects, picks, today, leftovers }: Props) {
  const isMobile = useIsMobile();
  const { members, meId } = usePeopleHere();
  const picked = usePickedToday();
  const [search, setSearch] = useState("");
  const close = () => {
    setSearch("");
    onClose();
    // Leftovers not picked again are let go: the task stays in its list.
    const unticked = leftovers?.tasks.filter((task) => !picked.has(task.id)) ?? [];
    if (!leftovers || unticked.length === 0) return;
    void change(async (store) => {
      for (const task of unticked) await store.unpick(task.id, leftovers.day);
    });
  };
  useBackButton(open, close);
  const { suggested, groups } = todayChoices(tasks, picks, projects, { today, meId, members });
  const found = search.trim().toLowerCase();
  const matches = (task: Item) => found === "" || (task.title ?? "").toLowerCase().includes(found);
  const reason = (why: Suggestion<Item>["why"]) =>
    why.kind === "leftover" ? `From ${leftoverDayName(why.day, today)}` : why.kind === "doing" ? "Doing" : `Due ${formatRowDay(why.day, today, { midSentence: true })}`;
  const choice = (task: Item, note?: string) => (
    <Choice key={task.id} task={task} note={note} ticked={picked.has(task.id)} onTick={() => void setToday(task, !picked.has(task.id), members)} />
  );
  const shownSuggestions = suggested.filter((s) => matches(s.task));
  const shownGroups = groups.map((g) => ({ ...g, tasks: g.tasks.filter(matches) })).filter((g) => g.tasks.length > 0);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        showCloseButton={false}
        // Full screen on a phone: it's a long list with a search field, and
        // the keyboard needs the room.
        className={cn("gap-0 p-0", isMobile ? "data-[side=bottom]:h-dvh data-[side=bottom]:border-t-0" : "w-96 sm:max-w-md")}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !(e.target instanceof HTMLInputElement)) {
            e.preventDefault();
            close();
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            const rows = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-choice]")];
            const at = rows.findIndex((row) => row === document.activeElement);
            const next = rows[Math.min(rows.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
            if (!next) return;
            e.preventDefault();
            next.focus();
          }
        }}
      >
        <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
          <SheetTitle className="flex-1 text-base">Choose for today</SheetTitle>
          <SheetDescription className="sr-only">Tap a task to do it today, or tap again to take it off</SheetDescription>
          <Button data-tap onClick={close}>
            Done
          </Button>
        </div>
        <InputGroup className="mx-4 mt-3 w-auto shrink-0 pointer-coarse:h-12">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a task" aria-label="Find a task" />
        </InputGroup>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 py-3">
          {shownSuggestions.length > 0 && (
            <Group heading="Suggested">{shownSuggestions.map((s) => choice(s.task, reason(s.why)))}</Group>
          )}
          {shownGroups.map((g) => (
            <Group key={g.projectId} heading={projectName(projects.find((p) => p.id === g.projectId))}>
              {g.tasks.map((task) => choice(task))}
            </Group>
          ))}
          {shownSuggestions.length === 0 && shownGroups.length === 0 && (
            <p className="px-2 py-6 text-center text-muted-foreground">{found ? "Nothing matches." : "Nothing to choose from yet."}</p>
          )}
        </div>
        <p className="shrink-0 border-t px-4 py-2.5 text-center text-muted-foreground" aria-live="polite">
          {picked.size} for today
        </p>
      </SheetContent>
    </Sheet>
  );
}

function Group({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section aria-label={heading} className="flex flex-col">
      <h3 className="px-2 pb-1 text-xs text-muted-foreground">{heading}</h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

// A task to tick for today, or untick.
function Choice({ task, note, ticked, onTick }: { task: Item; note: string | undefined; ticked: boolean; onTick: () => void }) {
  return (
    <li>
      <button
        type="button"
        data-choice
        aria-pressed={ticked}
        onClick={onTick}
        className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2 text-left outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:min-h-12"
      >
        {ticked ? <Check className="size-4 shrink-0 text-[var(--warning)]" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
        <span className="min-w-0 flex-1 truncate">{task.title || "Untitled"}</span>
        {note && <span className="shrink-0 text-xs text-muted-foreground">{note}</span>}
      </button>
    </li>
  );
}
