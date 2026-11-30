import { useSidebar } from "@/components/ui/sidebar";
import { useBackButton } from "@/lib/back";

type Props = { pageOpen: boolean; goBack: () => void };

// Android's Back closes the slid-out sidebar, then steps back through open
// tasks and notes to the page they came from, before it leaves the app.
export function BackButton({ pageOpen, goBack }: Props) {
  const { openMobile, setOpenMobile } = useSidebar();
  useBackButton(pageOpen, goBack);
  useBackButton(openMobile, () => setOpenMobile(false));
  return null;
}
