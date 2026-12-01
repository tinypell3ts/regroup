import { fromShared, wordsFrom, type Project, type SharedNote } from "@regroup/core";
import { useEffect, useState, type FormEvent } from "react";
import * as Y from "yjs";
import { ProjectPicker } from "@/components/ProjectPicker";
import { SectionPicker } from "@/components/SectionPicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useBackButton } from "@/lib/back";
import { change } from "@/lib/change";
import { openDoc } from "@/lib/doc";
import { addFiles } from "@/lib/files";
import { lastProject, rememberProject } from "@/lib/last-project";
import { linkNote } from "@/lib/link-notes";
import { clearShared, onShared, sharedFile, takeShared } from "@/lib/share";
import { useStoreQuery } from "@/lib/use-store-query";

type Props = {
  projects: readonly Project[];
  /** The note was saved here: show it. */
  onSaved: (projectId: string) => void;
};

// Save to notes, in the share menu: a link, text, or photos and files
// shared from another app, made into a note in the project and section
// you pick (starting on the project last added to on this device), with a title you can change. A link's page title
// and picture follow, as for a pasted link; files are added as Add files
// adds them.
export function SaveToRegroup({ projects, onSaved }: Props) {
  const [shared, setShared] = useState<SharedNote>();
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const sections = useStoreQuery(async (store) => (projectId ? store.noteSections(projectId) : []), [projectId]) ?? [];
  const close = () => {
    setShared(undefined);
    clearShared();
  };
  useBackButton(shared !== undefined, close);
  // Each share starts on the project last added to, once there are projects.
  const sharing = shared !== undefined;
  useEffect(() => {
    if (sharing) setProjectId((picked) => picked ?? lastProject(projects));
  }, [sharing, projects]);

  // On starting, and whenever something's shared while open.
  useEffect(() => {
    const look = () => {
      const taken = takeShared();
      if (!taken) return;
      const note = fromShared(taken);
      setShared(note);
      setTitle(note.title ?? "");
      setSectionId(null);
    };
    look();
    return onShared(look);
  }, []);

  const save = (e: FormEvent) => {
    e.preventDefault();
    const note = shared;
    if (!note || !projectId) return;
    rememberProject(projectId);
    setShared(undefined);
    const typed = title.trim();
    void (async () => {
      const id = await change(async (store) => {
        const made = await store.addNote(projectId, typed ? { title: typed } : {});
        if (sectionId) await store.placeNote(made, sectionId, 0);
        return made;
      });
      if (note.words) Y.applyUpdate(await openDoc(id), wordsFrom(note.words));
      if (note.url) void linkNote(id, note.url);
      const files = await Promise.all(note.files.filter((f) => !f.tooBig).map(sharedFile));
      if (files.length > 0) await addFiles(id, files);
      onSaved(projectId);
    })()
      .catch((failure: unknown) => console.error("saving a share:", failure))
      .finally(clearShared);
  };

  return (
    <Dialog open={shared !== undefined} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-w-sm">
        {/* min-w-0: a long link is cut short rather than widening the screen. */}
        <form onSubmit={save} className="flex min-w-0 flex-col gap-4">
          <DialogTitle>Save to notes</DialogTitle>
          <DialogDescription className="truncate">{shared ? describe(shared) : ""}</DialogDescription>
          {shared?.files
            .filter((f) => f.tooBig)
            .map((f) => (
              <p key={f.name} role="alert" className="text-destructive">
                {f.name} is too big: files can be up to 25 MB
              </p>
            ))}
          <dl className="grid grid-cols-[5rem_1fr] items-center gap-x-3 gap-y-2">
            <dt className="text-muted-foreground">Project</dt>
            <dd>
              <ProjectPicker
                value={projectId}
                projects={projects}
                onChange={(id) => {
                  setProjectId(id);
                  setSectionId(null);
                }}
              />
            </dd>
            {sections.length > 0 && (
              <>
                <dt className="text-muted-foreground">Section</dt>
                <dd>
                  <SectionPicker value={sectionId} sections={sections} onChange={setSectionId} />
                </dd>
              </>
            )}
          </dl>
          <Input data-tap aria-label="Title" placeholder={shared?.url ? "Title (or the page's own)" : "Title"} value={title} onChange={(e) => setTitle(e.target.value)} />
          <DialogFooter>
            <Button data-tap type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button data-tap type="submit" disabled={!projectId}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// What's being saved: the link, how many photos or files, or the words.
function describe(shared: SharedNote): string {
  if (shared.url) return shared.url;
  const files = shared.files.length;
  if (files === 0) return "A note from what you shared";
  const photos = shared.files.every((f) => f.mime.startsWith("image/"));
  return files === 1 ? (shared.files[0]?.name ?? "A file") : `${files} ${photos ? "photos" : "files"}`;
}
