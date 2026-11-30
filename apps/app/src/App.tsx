import { useState } from "react";
import { AppSidebar } from "@/components/AppSidebar";
import { NoProjectView } from "@/components/NoProjectView";
import { ProjectView } from "@/components/ProjectView";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useStoreQuery } from "@/lib/use-store-query";

export function App() {
  const projects = useStoreQuery((store) => store.projects(), []) ?? [];
  // Until you pick one, the first project is shown.
  const [picked, setPicked] = useState<string | null>();
  const selected = picked === undefined ? (projects[0]?.id ?? null) : picked;
  const project = projects.find((p) => p.id === selected);

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar projects={projects} selected={project ? project.id : null} onSelect={setPicked} />
        <SidebarInset>{project ? <ProjectView project={project} /> : <NoProjectView />}</SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
