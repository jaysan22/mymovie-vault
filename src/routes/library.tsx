import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { TitleSearch } from "@/components/title-search";
import { LibraryTable } from "@/components/library-table";
import { LibraryCards } from "@/components/library-cards";
import { LibraryFilterBar } from "@/components/library-filters";
import { Skeleton } from "@/components/ui/skeleton";
import { useTitlesQuery } from "@/hooks/use-titles-store";
import { useLibraryFilters } from "@/hooks/use-library-filters";
import { useIsMobileState } from "@/hooks/use-mobile";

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
  const { data: titles = [], isPending } = useTitlesQuery();
  const isMobile = useIsMobileState();
  const f = useLibraryFilters(titles);
  const ready = !isPending && isMobile !== undefined;

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-4 md:py-6 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="hidden md:block">
            <h1 className="text-xl font-semibold tracking-tight">Library</h1>
            <p className="text-xs text-muted-foreground mt-1">
              Click any column header to sort. Edit priority and status inline.
            </p>
          </div>
          <div className="md:w-96">
            <TitleSearch />
          </div>
        </div>
        {!ready ? (
          <LibrarySkeleton />
        ) : (
          <>
            <LibraryFilterBar f={f} mobile={isMobile} />
            {isMobile ? <LibraryCards rows={f.sorted} /> : <LibraryTable f={f} />}
          </>
        )}
      </div>
    </AppShell>
  );
}

function LibrarySkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading library">
      <Skeleton className="h-8 w-full max-w-xl" />
      <div className="border border-border rounded-md bg-surface divide-y divide-border">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-3">
            <Skeleton className="w-10 h-[60px] rounded-sm" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
