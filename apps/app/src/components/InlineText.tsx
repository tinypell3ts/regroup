import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Props = {
  value: string | null;
  onSave: (text: string) => void;
  "aria-label": string;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
};

// Text edited in place, as Linear's titles are: saved on Enter or on
// leaving the field, Escape undoes, and an empty field keeps what was
// there. Another device's edit shows up, unless you're typing over it.
export function InlineText({ value, onSave, placeholder, autoFocus, className, ...props }: Props) {
  const [draft, setDraft] = useState(value ?? "");
  const [editing, setEditing] = useState(false);
  const discard = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(value ?? "");
  }, [value, editing]);

  function finish() {
    setEditing(false);
    const text = draft.trim();
    if (discard.current || !text || text === value) {
      discard.current = false;
      setDraft(value ?? "");
      return;
    }
    onSave(text);
  }

  return (
    <input
      aria-label={props["aria-label"]}
      value={draft}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onFocus={() => setEditing(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === "Escape") discard.current = true;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      className={cn("min-w-0 rounded-md bg-transparent px-1.5 py-1 outline-none focus:bg-muted", className)}
    />
  );
}
