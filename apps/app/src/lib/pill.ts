// Linear's property pills: a rounded outline holding an icon and a value,
// as tall as a finger needs on a touch screen.
export const PILL = "inline-flex h-8 items-center gap-2 rounded-full border bg-background/60 px-3 text-sm hover:bg-muted pointer-coarse:h-12";

// A property's control on a task's or note's page (its status, priority,
// a date, who's doing it, its project): plain text that shows it's a
// button when hovered.
export const PROPERTY = "flex h-6 shrink-0 items-center gap-2 rounded hover:bg-muted";

// The same, for a property chosen from shadcn's Select (who's doing it,
// the area or project, the section): no box or chevron, and the app's
// text size, so it reads like the rest.
export const PROPERTY_SELECT = `${PROPERTY} border-0 bg-transparent px-1.5 py-0 text-base data-[size=sm]:h-6 data-[size=sm]:rounded dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:hidden`;
