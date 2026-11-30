import type { Member } from "@regroup/core";
import { initialsOf } from "@/lib/initials";
import { usePhotoUrl } from "@/lib/people";
import { tintOf } from "@/lib/tint";
import { cn } from "@/lib/utils";

type Person = Pick<Member, "id" | "email" | "name" | "photoHash">;

// A person: their photo in a circle, or their initials on a colour of
// their own. `id` stands in when who they are isn't known yet.
export function Avatar({ person, id, className }: { person: Person | undefined; id: string; className?: string }) {
  const photo = usePhotoUrl(person);
  return (
    <span
      aria-hidden
      style={photo ? undefined : { background: tintOf(person?.id ?? id) }}
      className={cn("grid size-6 shrink-0 place-items-center overflow-hidden rounded-full text-[0.625rem] font-semibold text-white", className)}
    >
      {photo ? <img src={photo} alt="" className="size-full object-cover" /> : person ? initialsOf(person.name ?? person.email) : "?"}
    </span>
  );
}
