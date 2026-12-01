import type { NoteSection } from "@regroup/core";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROPERTY_SELECT } from "@/lib/pill";

const UNSORTED = "unsorted";

type Props = {
  /** The section it's in, or null for Unsorted. */
  value: string | null;
  sections: readonly NoteSection[];
  onChange: (sectionId: string | null) => void;
};

// Which of a project's sections a note is in, or Unsorted.
export function SectionPicker({ value, sections, onChange }: Props) {
  return (
    <Select value={value ?? UNSORTED} onValueChange={(id) => onChange(id === UNSORTED ? null : id)}>
      <SelectTrigger data-tap size="sm" aria-label="Section" className={PROPERTY_SELECT}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={UNSORTED}>Unsorted</SelectItem>
        {sections.map((section) => (
          <SelectItem key={section.id} value={section.id}>
            {section.name || "Untitled section"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
