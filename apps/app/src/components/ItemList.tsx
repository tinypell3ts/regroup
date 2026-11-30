import { placeAt } from "@tiny-planner/core";
import { useState, type FormEvent } from "react";
import { ItemRow } from "@/components/ItemRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { change } from "@/lib/change";
import { useStoreQuery } from "@/lib/use-store-query";

// A project's items (or, for null, items in no project), and a field to add one at the end.
export function ItemList({ projectId }: { projectId: string | null }) {
  const items = useStoreQuery((store) => store.projectItems(projectId), [projectId]) ?? [];
  const labels = useStoreQuery((store) => store.labels(), []) ?? [];
  const itemLabels = useStoreQuery((store) => store.itemLabels(), []) ?? new Map<string, string[]>();
  const labelsOf = (id: string) => (itemLabels.get(id) ?? []).flatMap((l) => labels.filter((label) => label.id === l));
  const [title, setTitle] = useState("");

  async function add(event: FormEvent) {
    event.preventDefault();
    const text = title.trim();
    if (!text) return;
    setTitle("");
    await change(async (store) => {
      const placement = placeAt(items, items.length);
      await store.create("item", { title: text, status: "todo", project_id: projectId, sort_key: placement.key });
      for (const row of placement.rekey) await store.edit("item", row.id, { sort_key: row.key });
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={(e) => void add(e)} className="flex gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New item" aria-label="New item" />
        <Button type="submit">Add</Button>
      </form>
      <ul className="flex flex-col divide-y divide-border rounded-lg border">
        {items.map((item) => (
          <li key={item.id}>
            <ItemRow item={item} labels={labelsOf(item.id)} onSave={(fields) => void change((store) => store.edit("item", item.id, fields))} />
          </li>
        ))}
        {items.length === 0 && <li className="px-3 py-2 text-muted-foreground">No items yet</li>}
      </ul>
    </div>
  );
}
