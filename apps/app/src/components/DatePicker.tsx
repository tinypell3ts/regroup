import { localToday } from "@regroup/core";
import { CalendarDays, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBackButton } from "@/lib/back";
import { formatDay, fromPickerDate, toPickerDate } from "@/lib/day";
import { cn } from "@/lib/utils";

type Props = {
  /** The day, YYYY-MM-DD, or null for none. */
  value: string | null;
  onChange: (date: string | null) => void;
  /** What the date is, for screen readers: "Due date". */
  label: string;
  placeholder?: string;
  /** Days before this can't be picked (a due date before the start). */
  notBefore?: string | null;
  /** Days after this can't be picked (a start after the due date). */
  notAfter?: string | null;
  /** Shown in red: late. */
  late?: boolean;
  className?: string;
};

// A day, picked from a calendar, or cleared. Shown as "Mon 15 Mar".
export function DatePicker({ value, onChange, label, placeholder = "Set date", notBefore, notAfter, late, className }: Props) {
  const [open, setOpen] = useState(false);
  useBackButton(open, () => setOpen(false));
  const today = localToday();
  const pick = (date: string | null) => {
    onChange(date);
    setOpen(false);
  };
  const todayAllowed = (!notBefore || today >= notBefore) && (!notAfter || today <= notAfter);
  const disabled = [
    ...(notBefore ? [{ before: toPickerDate(notBefore) }] : []),
    ...(notAfter ? [{ after: toPickerDate(notAfter) }] : []),
  ];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-tap
          aria-label={value ? `${label}: ${formatDay(value, today)}` : `${label}: none`}
          className={cn(
            "flex h-6 shrink-0 items-center gap-2 rounded px-1.5 hover:bg-muted",
            value ? (late ? "text-destructive" : "") : "text-muted-foreground",
            className,
          )}
        >
          <CalendarDays className="size-4" />
          {value ? formatDay(value, today) : placeholder}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          weekStartsOn={1}
          selected={value ? toPickerDate(value) : undefined}
          defaultMonth={toPickerDate(value ?? today)}
          disabled={disabled}
          onSelect={(picked) => pick(picked ? fromPickerDate(picked) : null)}
        />
        <div className="flex justify-between gap-2 border-t p-2">
          <Button data-tap variant="ghost" size="sm" disabled={!todayAllowed} onClick={() => pick(today)}>
            Today
          </Button>
          {value && (
            <Button data-tap variant="ghost" size="sm" onClick={() => pick(null)}>
              <X />
              Clear
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
