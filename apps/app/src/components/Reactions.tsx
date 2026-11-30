import { REACTIONS, type Reactable, type ReactionEmoji } from "@regroup/core";
import { SmilePlus } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

// Reactions on a task, note or comment: each emoji used, with how many,
// yours marked, and tapping one adds or takes back yours; the button
// beside them offers all six.
export function Reactions({ ownerType, ownerId }: { ownerType: Reactable; ownerId: string }) {
  const found = useStoreQuery(async (store) => (await store.reactions(ownerType, [ownerId])).get(ownerId) ?? [], [ownerType, ownerId]) ?? [];
  const [picking, setPicking] = useState(false);
  useBackButton(picking, () => setPicking(false));
  const react = (emoji: ReactionEmoji) => void change((store) => store.react(ownerType, ownerId, emoji));

  return (
    <div className="flex flex-wrap items-center gap-1">
      {found.map(({ emoji, count, mine }) => (
        <button
          key={emoji}
          type="button"
          data-tap
          aria-pressed={mine}
          aria-label={`${emoji} ${count}${mine ? ", yours" : ""}`}
          onClick={() => react(emoji)}
          className={cn(
            "flex h-7 items-center gap-1 rounded-full border px-2 text-sm",
            mine ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted",
          )}
        >
          <span aria-hidden>{emoji}</span>
          <span>{count}</span>
        </button>
      ))}
      <Popover open={picking} onOpenChange={setPicking}>
        <PopoverTrigger data-tap aria-label="Add a reaction" title="Add a reaction" className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
          <SmilePlus className="size-4" />
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-auto flex-row gap-1 p-1">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              data-tap
              aria-label={emoji}
              onClick={() => {
                react(emoji);
                setPicking(false);
              }}
              className="grid size-9 place-items-center rounded-md text-lg hover:bg-muted"
            >
              {emoji}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
}
