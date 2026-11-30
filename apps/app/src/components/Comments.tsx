import type { Comment, Commentable, Member } from "@regroup/core";
import { Send } from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import { Reactions } from "@/components/Reactions";
import { Button } from "@/components/ui/button";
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

// A task's or note's comments, oldest first, each with who wrote it and
// when, its links clickable; a box to write another; your own can be
// edited and deleted. Enter sends and Shift+Enter starts a new line, but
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
            <CommentRow key={comment.id} comment={comment} writer={writerOf(comment, members, me)} mine={comment.writtenBy === me} />
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <Textarea
          aria-label="Write a comment"
          placeholder="Write a comment"
          value={draft}
          rows={1}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Escape leaves the box, rather than closing the panel.
            if (e.key === "Escape") {
              e.stopPropagation();
              e.currentTarget.blur();
            } else if (sendsOnEnter(e)) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-40 min-h-9 resize-none"
        />
        <Button data-tap size="icon" aria-label="Send" title="Send" disabled={draft.trim() === ""} onClick={send}>
          <Send />
        </Button>
      </div>
    </section>
  );
}

function CommentRow({ comment, writer, mine }: { comment: Comment; writer: string; mine: boolean }) {
  const [editing, setEditing] = useState<string>();
  const edited = comment.changedAt !== null && comment.writtenAt !== null && comment.changedAt > comment.writtenAt;
  const save = () => {
    const words = editing?.trim();
    setEditing(undefined);
    if (words && words !== comment.body) void change((store) => store.editComment(comment.id, words));
  };

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2 text-muted-foreground">
        <span className="font-medium text-foreground">{writer}</span>
        <span className="text-xs">
          {comment.writtenAt ? ago(comment.writtenAt) : ""}
          {edited ? ", edited" : ""}
        </span>
        {mine && editing === undefined && (
          <span className="ml-auto flex gap-1 text-xs">
            <button type="button" data-tap onClick={() => setEditing(comment.body)} className="rounded px-1 hover:bg-muted hover:text-foreground">
              Edit
            </button>
            <button type="button" data-tap onClick={() => void change((store) => store.deleteComment(comment.id))} className="rounded px-1 hover:bg-muted hover:text-destructive">
              Delete
            </button>
          </span>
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

// "You", or the writer by the start of their email: "lily" for lily@example.com.
function writerOf(comment: Comment, members: readonly Member[], me: string | undefined): string {
  if (comment.writtenBy === me) return "You";
  const email = members.find((m) => m.id === comment.writtenBy)?.email;
  return email ? (email.split("@")[0] ?? email) : "Someone";
}
