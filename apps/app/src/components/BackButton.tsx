import { useSidebar } from "@/components/ui/sidebar";
import { useBackButton } from "@/lib/back";

type Props = { panelOpen: boolean; closePanel: () => void };

// Android's Back closes the slid-out sidebar, then the item panel, before it leaves the app.
export function BackButton({ panelOpen, closePanel }: Props) {
  const { openMobile, setOpenMobile } = useSidebar();
  useBackButton(panelOpen, closePanel);
  useBackButton(openMobile, () => setOpenMobile(false));
  return null;
}
