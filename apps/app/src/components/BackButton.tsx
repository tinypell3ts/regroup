import { useSidebar } from "@/components/ui/sidebar";
import { useBackButton } from "@/lib/back";

type Props = {
  pageOpen: boolean;
  goBack: () => void;
  /** Another page than What's on is showing, with nothing open over it. */
  away: boolean;
  goHome: () => void;
};

// Android's Back closes the slid-out sidebar, then steps back through open
// tasks and notes to the page they came from, then from any other page to
// What's on, before it leaves the app.
export function BackButton({ pageOpen, goBack, away, goHome }: Props) {
  const { openMobile, setOpenMobile } = useSidebar();
  useBackButton(away && !pageOpen, goHome);
  useBackButton(pageOpen, goBack);
  useBackButton(openMobile, () => setOpenMobile(false));
  return null;
}
