import { ItemList } from "@/components/ItemList";
import { NoteGrid } from "@/components/NoteGrid";
import { TasksAndNotes, useTab } from "@/components/TasksAndNotes";
import { TopBar } from "@/components/TopBar";

type Props = {
  openId: string | undefined;
  onOpen: (id: string) => void;
  openNoteId: string | undefined;
  onOpenNote: (id: string) => void;
};

// The Inbox: tasks and notes that belong to no project yet.
export function NoProjectView({ openId, onOpen, openNoteId, onOpenNote }: Props) {
  const [tab, setTab] = useTab(null, onOpenNote);
  return (
    <div className="flex flex-col gap-4">
      <TopBar>
        <h1 data-tauri-drag-region className="flex-1 self-stretch content-center px-1.5 font-medium">
          Inbox
        </h1>
      </TopBar>
      <TasksAndNotes
        tab={tab}
        onTab={setTab}
        tasks={
          <div className="mx-auto w-full max-w-3xl px-4">
            <ItemList projectId={null} openId={openId} onOpen={onOpen} />
          </div>
        }
        notes={<NoteGrid projectId={null} openId={openNoteId} onOpen={onOpenNote} />}
      />
    </div>
  );
}
