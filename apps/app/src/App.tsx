import { Button } from "@/components/ui/button";

export function App() {
  return (
    <main className="flex min-h-screen flex-col items-start gap-4 p-8">
      <h1 className="text-lg font-medium">Tiny Planner</h1>
      <p className="text-muted-foreground">The app shell: Tauri, React, Tailwind and shadcn.</p>
      <Button>New item</Button>
    </main>
  );
}
