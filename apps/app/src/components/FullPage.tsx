import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs";
import { DragSpace, TopBar } from "@/components/TopBar";

type Props = {
  /** Where it sits, each step a link back, ending with its own name. */
  crumbs: readonly Crumb[];
  /** Buttons at the right of the top bar, such as Delete. */
  actions?: ReactNode;
  title: ReactNode;
  /** The rows of its properties list: a `dt` and a `dd` each. */
  properties: ReactNode;
  /** Everything else, down the middle. */
  children: ReactNode;
};

// A task or a note filling the main area: breadcrumbs in the top bar, the
// title, its properties on the right (as pills under the title on a
// narrow screen), and the rest down the middle at a width that reads well.
export function FullPage({ crumbs, actions, title, properties, children }: Props) {
  return (
    <div
      className="flex flex-col"
      onKeyDown={(e) => {
        // Escape in a field undoes the typing, and in a document leaves
        // it; anywhere else the app goes back.
        if (e.key === "Escape" && e.target instanceof HTMLElement && e.target.isContentEditable) e.target.blur();
      }}
    >
      <TopBar>
        <Breadcrumbs crumbs={crumbs} />
        <DragSpace />
        {actions}
      </TopBar>
      <div className="@container">
        <div className="mx-auto grid w-full max-w-5xl gap-x-10 gap-y-5 px-4 py-6 @3xl:grid-cols-[minmax(0,1fr)_18rem]">
          {title}
          <dl className={PROPERTIES}>
            {properties}
          </dl>
          <div className="flex min-w-0 flex-col gap-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

// Its properties: on a wide page a list down the right, each named, as
// Linear's; on a narrow one (a phone, or a narrow window) a wrap of pills
// under the title, as on a project's page, each saying what it is by its
// icon and value, so the words start on the first screen.
const PROPERTIES = [
  "flex flex-wrap items-center gap-2",
  "[&>dt]:sr-only [&>dd]:flex [&>dd]:min-h-8 [&>dd]:items-center [&>dd]:rounded-full [&>dd]:border [&>dd]:bg-background/60 [&>dd]:px-1 pointer-coarse:[&>dd]:min-h-12",
  "@3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1 @3xl:grid @3xl:grid-cols-[6rem_1fr] @3xl:content-start @3xl:gap-x-3 @3xl:gap-y-2 @3xl:border-l @3xl:pl-6",
  "@3xl:[&>dt]:not-sr-only @3xl:[&>dd]:min-h-0 @3xl:[&>dd]:rounded-none @3xl:[&>dd]:border-0 @3xl:[&>dd]:bg-transparent @3xl:[&>dd]:px-0",
].join(" ");

/** What a deleted task or note shows in place of itself. */
export function Gone({ crumbs, children }: { crumbs: readonly Crumb[]; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <TopBar>
        <Breadcrumbs crumbs={crumbs} />
      </TopBar>
      <p className="mx-auto w-full max-w-5xl px-4 py-6 text-muted-foreground">{children}</p>
    </div>
  );
}
