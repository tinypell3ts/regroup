import { useState } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { ItemDetail } from "@/components/ItemDetail";
import { NoProjectView } from "@/components/NoProjectView";
import { ProjectView } from "@/components/ProjectView";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { useStoreQuery } from "@/lib/use-store-query";

export function App() {
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  // Until you pick one, the first project is shown.
  const [picked, setPicked] = useState<string | null>();
  const selected = picked === undefined ? (projects[0]?.id ?? null) : picked;
  const project = projects.find((p) => p.id === selected);
  // The item open in the detail panel: beside the list, or the whole screen on a phone.
  const [openItem, setOpenItem] = useState<string>();
  const isMobile = useIsMobile();

  const select = (id: string | null) => {
    setPicked(id);
    setOpenItem(undefined);
  };
  const detail = openItem && <ItemDetail itemId={openItem} onOpen={setOpenItem} onClose={() => setOpenItem(undefined)} />;

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar projects={projects} selected={project ? project.id : null} onSelect={select} />
        <SidebarInset className="min-w-0 flex-row">
          <div className="flex min-w-0 flex-1 flex-col">
            {project ? (
              <ProjectView project={project} openId={openItem} onOpen={setOpenItem} />
            ) : (
              <NoProjectView openId={openItem} onOpen={setOpenItem} />
            )}
          </div>
          {!isMobile && detail && <aside className="flex w-[400px] shrink-0 flex-col border-l">{detail}</aside>}
        </SidebarInset>
        {isMobile && (
          <Sheet open={openItem !== undefined} onOpenChange={(open) => !open && setOpenItem(undefined)}>
            <SheetContent side="right" showCloseButton={false} className="w-full! max-w-none! gap-0 p-0">
              <SheetTitle className="sr-only">Item</SheetTitle>
              <SheetDescription className="sr-only">The item's details and subtasks</SheetDescription>
              {detail}
            </SheetContent>
          </Sheet>
        )}
      </SidebarProvider>
    </TooltipProvider>
  );
}
