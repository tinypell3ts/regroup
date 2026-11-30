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
// there. Another device's edit shows up, unless you've typed over it.
export function InlineText({ value, onSave, placeholder, autoFocus, className, ...props }: Props) {
  const [draft, setDraft] = useState(value ?? "");
  const [editing, setEditing] = useState(false);
  const discard = useRef(false);
  // The value the draft started from: while the draft still matches it,
  // nothing's been typed, so a new value can replace it even with focus.
  const base = useRef(value ?? "");

  useEffect(() => {
    setDraft((current) => {
      if (editing && current !== base.current) return current;
      // Setting it twice (as StrictMode does) gives the same result.
      base.current = value ?? "";
      return base.current;
    });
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
      onFocus={() => {
        base.current = draft;
        setEditing(true);
      }}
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
