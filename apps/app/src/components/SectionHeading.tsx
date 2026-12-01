import type { NoteSection } from "@regroup/core";
import { ArrowDown, ArrowUp, Ellipsis, Trash2 } from "lucide-react";
import { InlineText } from "@/components/InlineText";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { change } from "@/lib/change";

type Props = {
  section: NoteSection;
  index: number;
  /** How many sections the project has. */
  of: number;
  count: number;
  /** A section just added starts with its name to type. */
  autoFocus: boolean;
};

// A section's name, edited in place, and moving or deleting it: from its
// menu, or Alt with ↑ and ↓ in its name. Deleting it leaves its notes
// unsorted.
export function SectionHeading({ section, index, of, count, autoFocus }: Props) {
  const move = (by: -1 | 1) => {
    const to = index + by;
    if (to >= 0 && to < of) void change((store) => store.placeSection(section.id, to));
  };
  return (
    <div
      className="flex items-center gap-2"
      onKeyDown={(e) => {
        if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        move(e.key === "ArrowUp" ? -1 : 1);
      }}
    >
      <InlineText
        key={section.id}
        aria-label="Section name"
        value={section.name}
        placeholder="Untitled section"
        autoFocus={autoFocus}
        onSave={(name) => void change((store) => store.edit("note_section", section.id, { name }))}
        // As wide as its name, so its count follows it as Unsorted's does.
        className="-ml-1.5 max-w-xs font-medium field-sizing-content pointer-coarse:min-h-12"
      />
      <span className="text-muted-foreground">{count}</span>
      <DropdownMenu>
        <DropdownMenuTrigger data-tap aria-label="Section actions" className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
          <Ellipsis className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem disabled={index === 0} onSelect={() => move(-1)}>
            <ArrowUp />
            Move up
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === of - 1} onSelect={() => move(1)}>
            <ArrowDown />
            Move down
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => void change((store) => store.removeSection(section.id))}>
            <Trash2 />
            Delete section
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
