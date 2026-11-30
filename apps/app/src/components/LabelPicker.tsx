import type { Label } from "@tiny-planner/core";
import { Plus } from "lucide-react";
import { useState } from "react";
import { LabelChips } from "@/components/LabelChips";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { change } from "@/lib/change";
import { cn } from "@/lib/utils";

// Linear's label colours. A new label takes the next one round, unless you pick another.
export const LABEL_COLOURS = ["#5e6ad2", "#26b5ce", "#4cb782", "#f2c94c", "#f2994a", "#eb5757", "#ef4b91", "#95a2b3"] as const;

type Props = {
  itemId: string;
  /** Every label in the space. */
  labels: readonly Label[];
  /** The labels this item has. */
  labelIds: readonly string[];
};

// An item's labels, which open a list of every label: pick one to add or
// take it off, or type a new name to create one, in a colour you choose.
export function LabelPicker({ itemId, labels, labelIds }: Props) {
  const [query, setQuery] = useState("");
  const [colour, setColour] = useState<string>();
  const name = query.trim();
  const exists = labels.some((l) => l.name?.toLowerCase() === name.toLowerCase());
  const nextColour = colour ?? LABEL_COLOURS[labels.length % LABEL_COLOURS.length] ?? LABEL_COLOURS[0];

  const toggle = (labelId: string) =>
    void change((store) => (labelIds.includes(labelId) ? store.removeLabel(itemId, labelId) : store.addLabel(itemId, labelId)));

  async function create() {
    if (!name || exists) return;
    setQuery("");
    setColour(undefined);
    await change(async (store) => {
      const labelId = await store.create("label", { name, color: nextColour });
      await store.addLabel(itemId, labelId);
    });
  }

  const chosen = labels.filter((l) => labelIds.includes(l.id));
  return (
    <Popover
      onOpenChange={(open) => {
        if (open) return;
        setQuery("");
        setColour(undefined);
      }}
    >
      <PopoverTrigger
        data-tap
        aria-label="Labels"
        className="flex min-h-6 items-center rounded px-1.5 text-left text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {chosen.length > 0 ? <LabelChips labels={chosen} /> : "Add labels"}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <Command>
          <CommandInput placeholder="Find or create a label" value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandGroup>
              {labels.map((label) => (
                <CommandItem key={label.id} value={`${label.name ?? ""} ${label.id}`} data-checked={labelIds.includes(label.id)} onSelect={() => toggle(label.id)}>
                  {/* The colour chosen for the label: data, not a theme colour. */}
                  <span className="size-2.5 rounded-full" style={{ background: label.color ?? undefined }} />
                  {label.name}
                </CommandItem>
              ))}
            </CommandGroup>
            {name && !exists && (
              <CommandGroup heading="New label" forceMount>
                {/* Always shown while there's a new name, whatever the search matches. */}
                <CommandItem value={`create ${name}`} keywords={[name]} forceMount onSelect={() => void create()}>
                  <Plus />
                  Create “{name}”
                </CommandItem>
                <div role="radiogroup" aria-label="Colour" className="flex gap-1.5 px-2 py-1.5">
                  {LABEL_COLOURS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={c === nextColour}
                      aria-label={`Colour ${c}`}
                      onClick={() => setColour(c)}
                      className={cn("size-5 rounded-full ring-offset-2 ring-offset-popover", c === nextColour && "ring-2 ring-ring")}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </CommandGroup>
            )}
            {labels.length === 0 && !name && <p className="px-3 py-2 text-muted-foreground">Type a name to create your first label.</p>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
