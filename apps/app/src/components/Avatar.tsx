import { initialsOf } from "@/lib/initials";
import { tintOf } from "@/lib/tint";
import { cn } from "@/lib/utils";

// A person, as their initials in a circle of their own colour.
export function Avatar({ id, email, className }: { id: string; email: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ background: tintOf(id) }}
      className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[0.625rem] font-semibold text-white", className)}
    >
      {email ? initialsOf(email) : "?"}
    </span>
  );
}
