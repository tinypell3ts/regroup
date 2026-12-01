import type { Member } from "@regroup/core";
import { initialsOf } from "@/lib/initials";
import { usePhoto } from "@/lib/people";
import { tintOf } from "@/lib/tint";
import { cn } from "@/lib/utils";

type Person = Pick<Member, "id" | "email" | "name" | "photoHash">;

// A person: their photo in a circle, or their initials on a colour of
// their own. `id` stands in when who they are isn't known yet. While this
// device is still looking for their photo it's a plain circle, rather than
// initials that would change to the photo a moment later.
export function Avatar({ person, id, className }: { person: Person | undefined; id: string; className?: string }) {
  const photo = usePhoto(person);
  const looking = person !== undefined && !photo.looked;
  return (
    <span
      aria-hidden
      style={photo.url || looking ? undefined : { background: tintOf(person?.id ?? id) }}
      className={cn("grid size-6 shrink-0 place-items-center overflow-hidden rounded-full text-[0.625rem] font-semibold text-white", looking && "bg-muted", className)}
    >
      {photo.url ? <img src={photo.url} alt="" className="size-full object-cover" /> : looking ? null : person ? initialsOf(person.name ?? person.email) : "?"}
    </span>
  );
}
