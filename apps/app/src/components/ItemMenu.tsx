import { ITEM_STATUSES, assigneeChoices, assigneeLabel, assigneeOf, type Item, type Label, type Project } from "@regroup/core";
import { ArrowUpRight, CircleDot, FolderInput, SignalHigh, Sun, SunDim, Tag, Trash2, UserRound } from "lucide-react";
import { ItemStatusIcon, itemStatuses } from "@/components/ItemStatus";
import { PriorityIcon, priorities } from "@/components/Priority";
import { ProjectIcon } from "@/components/ProjectStatus";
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
import { projectName } from "@/lib/project-name";
import { Avatar } from "@/components/Avatar";
import { usePeopleHere } from "@/lib/account";
import { setToday } from "@/lib/today";
import { useEffect, useRef } from "react";

type Props = {
  item: Item;
  projects: readonly Project[];
  labels: readonly Label[];
  /** The labels this item has. */
  labelIds: readonly string[];
  /** Whether you've picked it for today. */
  today: boolean;
  onOpen: () => void;
  /** On a touch screen, where a press and hold let go without moving opens it. */
  openAt?: { x: number; y: number } | undefined;
  /** It's closed, after being opened at `openAt`. */
  onClosed?: () => void;
  children: React.ReactNode;
};

// Right-click on an item, as in Linear: open it, pick it for today (or not), change its status,
// priority, labels, project or (in a shared space) who's doing it, or delete it. On a touch
// screen, where pressing and holding drags, it opens where a press and hold is let go without
// moving (`openAt`), as a right-click there would.
export function ItemMenu({ item, projects, labels, labelIds, today, onOpen, openAt, onClosed, children }: Props) {
  const trigger = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!openAt) return;
    trigger.current?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: openAt.x, clientY: openAt.y }));
  }, [openAt]);
  const edit = (fields: Record<string, string | number | null>) => void change((store) => store.edit("item", item.id, fields));
  const { members, meId, shared } = usePeopleHere();
  return (
    <ContextMenu onOpenChange={(open) => !open && onClosed?.()}>
      <ContextMenuTrigger asChild disabled={isTouchOnly && !openAt}>
        <div ref={trigger}>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuItem onSelect={onOpen}>
          <ArrowUpRight />
          Open
          <ContextMenuShortcut>↵</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => void setToday(item, !today, members)}>
          {today ? <SunDim /> : <Sun />}
          {today ? "Not today" : "Do today"}
          <ContextMenuShortcut>D</ContextMenuShortcut>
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

        {/* A step belongs to its task's person, so only tasks are given to someone. */}
        {shared && !item.parentItemId && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <UserRound />
              Give to…
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              <ContextMenuRadioGroup value={assigneeOf(item, members) ?? ""} onValueChange={(id) => edit({ assignee_id: id || null })}>
                <ContextMenuRadioItem value="">Anyone</ContextMenuRadioItem>
                {assigneeChoices(members, meId).map((member) => (
                  <ContextMenuRadioItem key={member.id} value={member.id}>
                    <Avatar person={member} id={member.id} className="size-4 text-[0.5rem]" />
                    {assigneeLabel(member.id, members, meId)}
                  </ContextMenuRadioItem>
                ))}
              </ContextMenuRadioGroup>
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        <ContextMenuSub>
          {/* A subtask belongs to its parent's project. */}
          <ContextMenuSubTrigger disabled={item.parentItemId !== null}>
            <FolderInput />
            Project
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="max-h-72 overflow-y-auto">
            <ContextMenuRadioGroup
              value={item.projectId ?? ""}
              onValueChange={(id) => void change((store) => store.moveToProject(item.id, id))}
            >
              {projects.map((project) => (
                <ContextMenuRadioItem key={project.id} value={project.id}>
                  <ProjectIcon project={project} />
                  {projectName(project)}
                </ContextMenuRadioItem>
              ))}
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
