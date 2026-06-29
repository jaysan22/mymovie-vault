import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { TitleSearch } from "@/components/title-search";
import { LibraryTable } from "@/components/library-table";
import { useTitlesQuery } from "@/hooks/use-titles-store";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "Library — MovieVault" },
      { name: "description", content: "Sort and filter your full movie and show library." },
    ],
  }),
  component: Library,
});

function Library() {
  const { data: titles = [] } = useTitlesQuery();
  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Library</h1>
            <p className="text-xs text-muted-foreground mt-1">Click any column header to sort. Edit priority and status inline.</p>
          </div>
          <div className="md:w-96"><TitleSearch /></div>
        </div>
        <LibraryTable titles={titles} />
      </div>
    </AppShell>
  );
}
