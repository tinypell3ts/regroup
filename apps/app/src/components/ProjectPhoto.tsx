import type { Project } from "@regroup/core";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { change } from "@/lib/change";
import { setProjectPhoto, useFileUrl } from "@/lib/files";
import { tintOf } from "@/lib/tint";
import { cn } from "@/lib/utils";

// A project's picture: its photo, or its first letter on a colour of its
// own. Its menu adds, changes or removes the photo; a photo can be
// dragged onto it too.
export function ProjectPhoto({ project, className }: { project: Project; className?: string }) {
  const url = useFileUrl(project.imagePreviewHash);
  const picker = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const use = (file: File | undefined) => {
    if (!file) return;
    setProjectPhoto(project.id, file)
      .then(setProblem)
      .catch(() => setProblem("That photo couldn't be added. Try again."));
  };
  const onDrag = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "drop") use(e.dataTransfer.files[0]);
  };

  return (
    <div className="flex flex-col gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={project.imageHash ? "Change the project's photo" : "Add a photo to the project"}
          onDragOver={onDrag}
          onDrop={onDrag}
          style={url ? undefined : { background: tintOf(project.id) }}
          className={cn("grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl text-2xl font-semibold text-white", className)}
        >
          {url ? <img src={url} alt="" className="size-full object-cover" /> : (project.title?.trim()[0]?.toUpperCase() ?? "?")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => picker.current?.click()}>
            <ImagePlus />
            {project.imageHash ? "Change photo" : "Add a photo"}
          </DropdownMenuItem>
          {project.imageHash && (
            <DropdownMenuItem variant="destructive" onSelect={() => void change((store) => store.setProjectPhoto(project.id, null))}>
              <Trash2 />
              Remove photo
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => (use(e.target.files?.[0]), (e.target.value = ""))} />
      {problem && (
        <p role="alert" className="text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
