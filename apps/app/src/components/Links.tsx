import { Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBackButton } from "@/lib/back";
import { cn } from "@/lib/utils";

// Lists of linked things in a panel, each opened by its title and
// unlinked by its cross, and a searchable list to link more.

/** Something linked, or that could be. */
export type Linked = Readonly<{
  id: string;
  title: string;
  icon: ReactNode;
  finished: boolean;
  /** Where it is, when that's worth saying: another project, say. */
  place?: string | undefined;
}>;

type LinkedListProps = {
  shown: readonly Linked[];
  onOpen: (id: string) => void;
  onRemove: (other: Linked) => void;
  /** What its cross says: "Stop waiting on The venue". */
  removeLabel: (title: string) => string;
};

export function LinkedList({ shown, onOpen, onRemove, removeLabel }: LinkedListProps) {
  return (
    <ul className="flex flex-col">
      {shown.map((other) => (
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
            onClick={() => onRemove(other)}
            className="grid size-6 place-items-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

type AddLinkProps = {
  label: string;
  find: string;
  candidates: readonly Linked[];
  onPick: (thing: Linked) => void;
};

// A searchable list of what can be linked.
export function AddLink({ label, find, candidates, onPick }: AddLinkProps) {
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
