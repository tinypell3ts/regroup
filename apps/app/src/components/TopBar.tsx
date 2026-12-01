import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { isMacOS } from "@/lib/platform";
import { cn } from "@/lib/utils";

// The bar across the top of the main area, 44 points tall to line up with
// macOS's traffic lights. It stays put while the page scrolls under it. On macOS it's also the
// window's title bar: dragging its empty parts moves the window, and with
// the sidebar collapsed it leaves room for the traffic lights.
export function TopBar({ children }: { children: React.ReactNode }) {
  const { state, isMobile } = useSidebar();
  return (
    <header
      data-tauri-drag-region
      data-title-bar
      className={cn("sticky top-[env(safe-area-inset-top)] z-20 flex h-[44px] shrink-0 items-center gap-2 border-b bg-background px-3", isMacOS && !isMobile && state === "collapsed" && "pl-20")}
    >
      <SidebarTrigger data-tap />
      {children}
    </header>
  );
}

/** Empty space in the top bar that still drags the window. */
export function DragSpace() {
  return <div data-tauri-drag-region className="flex-1 self-stretch" />;
}
