import { TabsList, TabsTrigger } from "@/components/ui/tabs";

type Option<T extends string> = { value: T; label: string; title?: string };

// A choice of views as shadcn's segmented tabs, inside a Tabs: Everyone /
// Just me, Tasks / Notes, the timeline's Weeks / Months / Year. The same
// size wherever they are, so they fit the 44-point top bar; on a touch
// screen each tab's hit area reaches above and below it rather than the
// tab itself growing to 3rem (what data-tap would do).
export function Segments<T extends string>({ label, options }: { label: string; options: readonly Option<T>[] }) {
  return (
    <TabsList aria-label={label} className="shrink-0">
      {options.map((option) => (
        <TabsTrigger
          key={option.value}
          value={option.value}
          title={option.title}
          className="px-3 pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5"
        >
          {option.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
