import { ItemList } from "@/components/ItemList";
import { TopBar } from "@/components/TopBar";

// The Inbox: tasks that belong to no project yet.
export function NoProjectView({ openId, onOpen }: { openId: string | undefined; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <TopBar>
        <h1 data-tauri-drag-region className="flex-1 self-stretch content-center px-1.5 font-medium">
          Inbox
        </h1>
      </TopBar>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4">
        <ItemList projectId={null} openId={openId} onOpen={onOpen} />
      </div>
    </div>
  );
}
