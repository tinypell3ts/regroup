import { AccountError, type Invite, type Space } from "@regroup/core";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { inviteToSpace, joinSpace } from "@/lib/account";
import { useBackButton } from "@/lib/back";
import { onCommand } from "@/lib/commands";

// Inviting someone to the space on screen, and joining a space with a
// code someone gave you. Both need the server, so both say so when it
// can't be reached.

const OFFLINE = "Can't reach the server. Check your connection and try again.";

function why(failure: unknown): string {
  return failure instanceof AccountError ? `${failure.message}.` : OFFLINE;
}

export function SpaceInvites({ space }: { space: Space }) {
  const [inviting, setInviting] = useState(false);
  const [joining, setJoining] = useState(false);
  useEffect(() => onCommand("invite", () => setInviting(true)), []);
  useEffect(() => onCommand("join-space", () => setJoining(true)), []);
  return (
    <>
      <InviteDialog space={space} open={inviting} onOpenChange={setInviting} />
      <JoinDialog open={joining} onOpenChange={setJoining} />
    </>
  );
}

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

// A new code each time it opens: it works once, for a week.
function InviteDialog({ space, open, onOpenChange }: DialogProps & { space: Space }) {
  const [invite, setInvite] = useState<Invite>();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  useBackButton(open, () => onOpenChange(false));

  useEffect(() => {
    if (!open) return;
    let live = true;
    setInvite(undefined);
    setError(undefined);
    setCopied(false);
    inviteToSpace(space.id)
      .then((made) => live && setInvite(made))
      .catch((failure: unknown) => live && setError(why(failure)));
    return () => {
      live = false;
    };
  }, [open, space.id]);

  const copy = () => {
    if (!invite) return;
    navigator.clipboard
      .writeText(invite.code)
      .then(() => setCopied(true))
      .catch(() => setError("Couldn't copy the code: write it down instead."));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Invite to {space.name}</DialogTitle>
        <DialogDescription>Give this code to the person you're inviting. Once they've signed in, they choose Join a space and type it in.</DialogDescription>
        <div className="flex min-h-16 items-center justify-center rounded-lg bg-muted/50">
          {invite ? (
            <span className="font-mono text-2xl tracking-widest select-all">{invite.code}</span>
          ) : error ? null : (
            <span className="text-muted-foreground">Making a code…</span>
          )}
        </div>
        {invite && (
          <p className="text-muted-foreground">
            It works once, until {new Date(invite.expiresAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}.
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button data-tap variant="outline">
              Done
            </Button>
          </DialogClose>
          <Button data-tap onClick={copy} disabled={!invite}>
            {copied ? "Copied" : "Copy code"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JoinDialog({ open, onOpenChange }: DialogProps) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useBackButton(open, () => onOpenChange(false));

  useEffect(() => {
    if (!open) return;
    setCode("");
    setError(undefined);
    setBusy(false);
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    // On success the app starts again in the space joined.
    joinSpace(code).catch((failure: unknown) => {
      setError(why(failure));
      setBusy(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogTitle>Join a space</DialogTitle>
          <DialogDescription>Type the invite code you were given.</DialogDescription>
          <Input
            data-tap
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABCDE-FGHJK"
            className="font-mono tracking-widest uppercase"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button data-tap type="button" variant="outline" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button data-tap type="submit" disabled={busy || code.trim() === ""}>
              {busy ? "Joining…" : "Join"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
