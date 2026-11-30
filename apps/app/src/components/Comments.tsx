import { nameOf, type Comment, type Commentable, type Member } from "@regroup/core";
import { ArrowUp, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { Reactions } from "@/components/Reactions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { useMembers } from "@/lib/account";
import { change } from "@/lib/change";
import { openLink } from "@/lib/open-link";
import { isTouchOnly } from "@/lib/pointer";
import { currentSpaceId, currentUserId } from "@/lib/store";
import { piecesOf } from "@/lib/text-links";
import { ago } from "@/lib/time";
import { useStoreQuery } from "@/lib/use-store-query";

type Props = { ownerType: Commentable; ownerId: string };

// A task's or note's comments, oldest first, each a card with who wrote
// it (their initials in a circle of their own colour) and when, its links
// clickable; a box to write another; your own can be edited and deleted
// from its menu. Enter sends and Shift+Enter starts a new line, but
// on a phone, where there's no Shift, Enter is a new line and Send sends.
export function Comments({ ownerType, ownerId }: Props) {
  const comments = useStoreQuery((store) => store.comments(ownerType, ownerId), [ownerType, ownerId]) ?? [];
  const members = useMembers(currentSpaceId());
  const me = currentUserId();
  const [draft, setDraft] = useState("");
  // Open, its comments are seen: now, and as more arrive.
  const latest = comments.at(-1)?.id;
  useEffect(() => {
    void change((store) => store.markSeen(ownerType, ownerId));
  }, [ownerType, ownerId, latest]);

  const send = () => {
    const words = draft.trim();
    if (!words) return;
    setDraft("");
    void change((store) => store.addComment(ownerType, ownerId, words));
  };

  return (
    <section aria-label="Comments" className="flex flex-col gap-3">
      <h3 className="font-medium">Comments</h3>
      {comments.length > 0 && (
        <ul className="flex flex-col gap-3">
          {comments.map((comment) => (
            <CommentRow
              key={comment.id}
              comment={comment}
              writer={writerOf(comment, members, me)}
              person={members.find((m) => m.id === comment.writtenBy)}
              mine={comment.writtenBy === me}
            />
          ))}
        </ul>
      )}
      <div className="flex flex-col rounded-lg border bg-card focus-within:border-ring">
        <Textarea
          aria-label="Leave a comment"
          placeholder="Leave a comment…"
          value={draft}
          rows={1}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Escape leaves the box, rather than going back.
            if (e.key === "Escape") {
              e.stopPropagation();
              e.currentTarget.blur();
            } else if (sendsOnEnter(e)) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-40 min-h-16 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <Button
          data-tap
          size="icon-sm"
          aria-label="Send"
          title="Send"
          disabled={draft.trim() === ""}
          onClick={send}
          className="m-2 mt-0 self-end rounded-full"
        >
          <ArrowUp />
        </Button>
      </div>
    </section>
  );
}

type RowProps = { comment: Comment; writer: string; person: Member | undefined; mine: boolean };

function CommentRow({ comment, writer, person, mine }: RowProps) {
  const [editing, setEditing] = useState<string>();
  const edited = comment.changedAt !== null && comment.writtenAt !== null && comment.changedAt > comment.writtenAt;
  const save = () => {
    const words = editing?.trim();
    setEditing(undefined);
    if (words && words !== comment.body) void change((store) => store.editComment(comment.id, words));
  };

  return (
    <li className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Avatar person={person} id={comment.writtenBy ?? comment.id} />
        <span className="font-medium text-foreground">{writer}</span>
        <span className="text-xs">
          {comment.writtenAt ? ago(comment.writtenAt) : ""}
          {edited ? ", edited" : ""}
        </span>
        {mine && editing === undefined && (
          <DropdownMenu>
            <DropdownMenuTrigger data-tap aria-label="Comment actions" className="ml-auto grid size-6 place-items-center rounded hover:bg-muted hover:text-foreground">
              <Ellipsis className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setEditing(comment.body)}>
                <Pencil />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => void change((store) => store.deleteComment(comment.id))}>
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {editing === undefined ? (
        <>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
            {piecesOf(comment.body).map((piece, i) =>
              "url" in piece ? (
                <button key={i} type="button" onClick={() => openLink(piece.url)} className="text-primary underline underline-offset-2">
                  {piece.text}
                </button>
              ) : (
                <span key={i}>{piece.text}</span>
              ),
            )}
          </p>
          <Reactions ownerType="comment" ownerId={comment.id} />
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Textarea
            aria-label="Edit your comment"
            autoFocus
            value={editing}
            onChange={(e) => setEditing(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setEditing(undefined);
              } else if (sendsOnEnter(e)) {
                e.preventDefault();
                save();
              }
            }}
            className="min-h-16"
          />
          <div className="flex gap-2">
            <Button data-tap size="sm" onClick={save} disabled={!editing?.trim()}>
              Save
            </Button>
            <Button data-tap size="sm" variant="ghost" onClick={() => setEditing(undefined)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

// Enter sends, except with Shift, or on a phone, where it's a new line.
const sendsOnEnter = (e: KeyboardEvent) => e.key === "Enter" && !e.shiftKey && !isTouchOnly && !e.nativeEvent.isComposing;

// "You", or the writer by their name, else the start of their email: "lily" for lily@example.com.
function writerOf(comment: Comment, members: readonly Member[], me: string | undefined): string {
  if (comment.writtenBy === me) return "You";
  const writer = members.find((m) => m.id === comment.writtenBy);
  return writer ? nameOf(writer) : "Someone";
}
