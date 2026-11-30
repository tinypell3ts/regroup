import type { Attachment, Note } from "@regroup/core";
import { Camera, File, FileText, ImageOff, Paperclip, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { addFiles, openFile, useFileUrl } from "@/lib/files";
import { isTouchOnly } from "@/lib/pointer";
import { sizeOf } from "@/lib/size";
import { useStoreQuery } from "@/lib/use-store-query";
import { cn } from "@/lib/utils";

type Waiting = ReadonlyMap<string, string | null>;

// A note's photos and files: photos as a grid of previews that open
// large, other files as rows that open in the device's own app. Files are
// added from a picker (or the camera, on a phone) or dragged in, and say
// so while they haven't reached the server, or why it refused them.
export function NoteFiles({ note }: { note: Note }) {
  const found = useStoreQuery(
    async (store) => ({
      files: await store.attachments(note.id),
      waiting: new Map((await store.waitingUploads()).map((w) => [w.hash, w.refused] as const)),
    }),
    [note.id],
  );
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [viewing, setViewing] = useState<Attachment>();
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  const add = (picked: FileList | null) => {
    if (!picked || picked.length === 0) return;
    addFiles(note.id, [...picked])
      .then(setProblems)
      .catch(() => setProblems(["Those files couldn't be added. Try again."]));
  };
  const open = (file: Attachment) => {
    setProblems([]);
    openFile(file)
      .then((result) => {
        if (result === "not yet") setProblems([`${file.name ?? "That file"} isn't here yet: it arrives once it's saved online.`]);
        if (result === "no app") setProblems([`Nothing on this device opens ${file.name ?? "that file"}.`]);
      })
      .catch(() => setProblems([`${file.name ?? "That file"} couldn't be opened.`]));
  };
  const remove = (file: Attachment) => void change((store) => store.detach(file.id));
  // Files dragged in from the Finder; not links, which make notes of their own.
  const onDrag = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "drop") add(e.dataTransfer.files);
  };

  if (!found) return null;
  const photos = found.files.filter((f) => f.previewHash);
  const others = found.files.filter((f) => !f.previewHash);

  return (
    <section aria-label="Files" onDragOver={onDrag} onDrop={onDrag} className="flex flex-col gap-2">
      <h3 className="font-medium">Files</h3>
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((file) => (
            <li key={file.id} className="group relative">
              <button type="button" onClick={() => setViewing(file)} className="block aspect-square w-full overflow-hidden rounded-md bg-muted" aria-label={`Open ${file.name ?? "photo"}`}>
                <Preview hash={file.previewHash} />
              </button>
              <Status file={file} waiting={found.waiting} className="absolute inset-x-1 bottom-1 rounded bg-background/80 px-1 text-xs" />
              <RemoveButton file={file} onRemove={remove} className="absolute top-1 right-1 bg-background/80" />
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul className="flex flex-col">
          {others.map((file) => (
            <li key={file.id} className="group flex min-h-9 items-center gap-2 rounded px-1 hover:bg-muted/40 pointer-coarse:min-h-12">
              {file.mime === "application/pdf" ? <FileText className="size-4 shrink-0 text-muted-foreground" /> : <File className="size-4 shrink-0 text-muted-foreground" />}
              <button type="button" onClick={() => open(file)} className="flex min-w-0 flex-1 flex-col text-left">
                <span className="truncate">{file.name || "Untitled"}</span>
                <span className="text-xs text-muted-foreground">
                  {file.size !== null && sizeOf(file.size)} <Status file={file} waiting={found.waiting} />
                </span>
              </button>
              <RemoveButton file={file} onRemove={remove} />
            </li>
          ))}
        </ul>
      )}
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-destructive">
          {problem}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button data-tap variant="ghost" size="sm" className="text-muted-foreground" onClick={() => picker.current?.click()}>
          <Paperclip />
          Add files
        </Button>
        {isTouchOnly && (
          <Button data-tap variant="ghost" size="sm" className="text-muted-foreground" onClick={() => camera.current?.click()}>
            <Camera />
            Take a photo
          </Button>
        )}
      </div>
      <input ref={picker} type="file" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
      <PhotoViewer file={viewing} onClose={() => setViewing(undefined)} />
    </section>
  );
}

function Preview({ hash }: { hash: string | null }) {
  const url = useFileUrl(hash);
  return url ? <img src={url} alt="" className="size-full object-cover" /> : <ImageOff aria-hidden className="m-auto size-5 h-full text-muted-foreground" />;
}

// Whether the file has reached the server: nothing to say once it has.
function Status({ file, waiting, className }: { file: Attachment; waiting: Waiting; className?: string }) {
  if (!file.fileHash || !waiting.has(file.fileHash)) return null;
  const refused = waiting.get(file.fileHash);
  return <span className={cn(refused ? "text-destructive" : "text-muted-foreground", className)}>{refused ?? "Not saved online yet"}</span>;
}

function RemoveButton({ file, onRemove, className }: { file: Attachment; onRemove: (file: Attachment) => void; className?: string }) {
  return (
    <button
      type="button"
      data-tap
      aria-label={`Remove ${file.name ?? "file"}`}
      title="Remove"
      onClick={() => onRemove(file)}
      className={cn(
        "grid size-6 place-items-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100",
        className,
      )}
    >
      <X className="size-3.5" />
    </button>
  );
}

// A photo large, from the full file once it's here, its preview until then.
function PhotoViewer({ file, onClose }: { file: Attachment | undefined; onClose: () => void }) {
  useBackButton(file !== undefined, onClose);
  const full = useFileUrl(file?.fileHash);
  const preview = useFileUrl(file?.previewHash);
  return (
    <Dialog open={file !== undefined} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-[95vw] p-2 sm:max-w-[90vw]">
        <DialogTitle className="truncate px-2">{file?.name ?? "Photo"}</DialogTitle>
        <DialogDescription className="sr-only">The photo, large</DialogDescription>
        {full ?? preview ? (
          <img src={full ?? preview} alt={file?.name ?? ""} className="max-h-[80vh] w-full object-contain" />
        ) : (
          <p className="p-8 text-center text-muted-foreground">This photo isn't here yet: it arrives once it's saved online.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
