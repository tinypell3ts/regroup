import { ITEM_STATUSES, type Item, type Label, type Project } from "@tiny-planner/core";
import { ArrowUpRight, CircleDot, FolderInput, Inbox, SignalHigh, Tag, Trash2 } from "lucide-react";
import { ItemStatusIcon, itemStatuses } from "@/components/ItemStatus";
import { PriorityIcon, priorities } from "@/components/Priority";
import { ProjectStatusIcon } from "@/components/ProjectStatus";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { change } from "@/lib/change";
import { isTouchOnly } from "@/lib/pointer";

const NO_PROJECT = "none";

type Props = {
  item: Item;
  projects: readonly Project[];
  labels: readonly Label[];
  /** The labels this item has. */
  labelIds: readonly string[];
  onOpen: () => void;
  children: React.ReactNode;
};

// Right-click on an item, as in Linear: open it, change its status,
// priority, labels or project, or delete it. Not on touch screens, where
// pressing and holding drags.
export function ItemMenu({ item, projects, labels, labelIds, onOpen, children }: Props) {
  const edit = (fields: Record<string, string | number>) => void change((store) => store.edit("item", item.id, fields));
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={isTouchOnly}>
        <div>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuItem onSelect={onOpen}>
          <ArrowUpRight />
          Open
          <ContextMenuShortcut>↵</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuSeparator />

        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <CircleDot />
            Status
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuRadioGroup value={item.status ?? ""} onValueChange={(status) => edit({ status })}>
              {ITEM_STATUSES.map((s) => (
                <ContextMenuRadioItem key={s} value={s}>
                  <ItemStatusIcon status={s} />
                  {itemStatuses[s].label}
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <SignalHigh />
            Priority
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuRadioGroup value={String(item.priority ?? 0)} onValueChange={(p) => edit({ priority: Number(p) })}>
              {priorities.map((p) => (
                <ContextMenuRadioItem key={p.value} value={String(p.value)}>
                  <PriorityIcon priority={p.value} />
                  {p.label}
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <Tag />
            Labels
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="max-h-72 overflow-y-auto">
            {labels.length === 0 && <ContextMenuItem disabled>No labels yet</ContextMenuItem>}
            {labels.map((label) => (
              <ContextMenuCheckboxItem
                key={label.id}
                checked={labelIds.includes(label.id)}
                // Stays open, so several labels can be ticked at once.
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(on) => void change((store) => (on ? store.addLabel(item.id, label.id) : store.removeLabel(item.id, label.id)))}
              >
                {/* The colour chosen for the label: data, not a theme colour. */}
                <span className="size-2.5 rounded-full" style={{ background: label.color ?? undefined }} />
                {label.name}
              </ContextMenuCheckboxItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuSub>
          {/* A subtask belongs to its parent's project. */}
          <ContextMenuSubTrigger disabled={item.parentItemId !== null}>
            <FolderInput />
            Project
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="max-h-72 overflow-y-auto">
            <ContextMenuRadioGroup
              value={item.projectId ?? NO_PROJECT}
              onValueChange={(id) => void change((store) => store.moveToProject(item.id, id === NO_PROJECT ? null : id))}
            >
              {projects.map((project) => (
                <ContextMenuRadioItem key={project.id} value={project.id}>
                  <ProjectStatusIcon status={project.status} />
                  {project.title || "Untitled project"}
                </ContextMenuRadioItem>
              ))}
              <ContextMenuRadioItem value={NO_PROJECT}>
                <Inbox />
                No project
              </ContextMenuRadioItem>
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => void change((store) => store.remove("item", item.id))}>
          <Trash2 />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
