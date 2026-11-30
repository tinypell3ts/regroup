import { MAX_NAME } from "@regroup/core";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMe } from "@/lib/account";
import { useBackButton } from "@/lib/back";
import { onCommand } from "@/lib/commands";
import { removeMyPhoto, setMyName, setMyPhoto } from "@/lib/people";
import { isTouchOnly } from "@/lib/pointer";

// Your name and photo, as everyone who shares a space with you sees them.
// They're your account's, so they're the same in every space, and need a
// connection to change.
export function ProfileDialog() {
  const [open, setOpen] = useState(false);
  const me = useMe();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  useBackButton(open, () => setOpen(false));
  useEffect(() => onCommand("profile", () => setOpen(true)), []);
  // Starts from your name as it is, each time it opens.
  useEffect(() => {
    if (!open) return;
    setName(me?.name ?? "");
    setProblem(undefined);
  }, [open, me?.name]);

  // Each change goes online straight away; offline, it says so.
  const attempt = async (work: () => Promise<string | undefined | void>) => {
    setBusy(true);
    setProblem(undefined);
    try {
      const refused = await work();
      if (refused) setProblem(refused);
    } catch {
      setProblem("Can't connect right now. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  };
  const pick = (photo: File | undefined) => photo && void attempt(() => setMyPhoto(photo));
  const save = () => attempt(async () => {
    if (name.trim() !== (me?.name ?? "")) await setMyName(name);
    setOpen(false);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Your profile</DialogTitle>
        <DialogDescription>Everyone in your spaces sees your name and photo.</DialogDescription>
        <div className="flex items-center gap-4">
          <Avatar person={me} id={me?.id ?? "me"} className="size-16 text-xl" />
          <div className="flex flex-col items-start gap-1">
            <Button data-tap variant="outline" size="sm" disabled={busy} onClick={() => picker.current?.click()}>
              <ImagePlus />
              {me?.photoHash ? "Change photo" : "Add a photo"}
            </Button>
            {isTouchOnly && (
              <Button data-tap variant="ghost" size="sm" disabled={busy} onClick={() => camera.current?.click()}>
                <Camera />
                Take a photo
              </Button>
            )}
            {me?.photoHash && (
              <Button data-tap variant="ghost" size="sm" disabled={busy} onClick={() => void attempt(removeMyPhoto)}>
                <Trash2 />
                Remove photo
              </Button>
            )}
          </div>
        </div>
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
        <input ref={camera} type="file" accept="image/*" capture="user" hidden onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
        <label className="flex flex-col gap-1.5">
          <span className="text-muted-foreground">Your name</span>
          <Input
            value={name}
            maxLength={MAX_NAME}
            placeholder={me?.email.split("@")[0] ?? ""}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void save()}
          />
        </label>
        {problem && (
          <p role="alert" className="text-destructive">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button data-tap disabled={busy} onClick={() => void save()}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
