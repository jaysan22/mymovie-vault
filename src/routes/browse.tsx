import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { AppShell } from "@/components/app-shell";
import { TitleCarousel } from "@/components/title-carousel";
import { useTitlesQuery } from "@/hooks/use-titles-store";
import type { TitleListItem } from "@/lib/titles";

export const Route = createFileRoute("/browse")({
  head: () => ({
    meta: [
      { title: "Browse — MovieVault" },
      { name: "description", content: "Browse your library by genre in a gallery view." },
    ],
  }),
  component: Browse,
});

function Browse() {
  const { data: titles = [] } = useTitlesQuery();

  const rows = useMemo(() => {
    const watchlist = titles
      .filter((t) => t.status === "Watchlist")
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

    const watching = titles.filter((t) => t.status === "Watching");

    const byGenre = new Map<string, TitleListItem[]>();
    titles.forEach((t) => {
      t.genres?.forEach((g) => {
        if (!byGenre.has(g)) byGenre.set(g, []);
        byGenre.get(g)!.push(t);
      });
    });
    const genreRows = Array.from(byGenre.entries())
      .filter(([, list]) => list.length > 0)
      .sort((a, b) => b[1].length - a[1].length)
      .map(([genre, list]) => ({
        label: genre,
        titles: [...list].sort((a, b) => (b.imdb_rating ?? 0) - (a.imdb_rating ?? 0)),
      }));

    return { watchlist, watching, genreRows };
  }, [titles]);

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 space-y-8">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Browse</h1>
          <p className="text-xs text-muted-foreground mt-1">Your library, organized by genre.</p>
        </div>

        {titles.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-20">
            Nothing in your library yet. Add titles from the Library page.
          </div>
        ) : (
          <div className="space-y-7">
            {rows.watching.length > 0 && <TitleCarousel label="Continue watching" titles={rows.watching} />}
            {rows.watchlist.length > 0 && <TitleCarousel label="Your watchlist" titles={rows.watchlist} />}
            {rows.genreRows.map((r) => (
              <TitleCarousel key={r.label} label={r.label} titles={r.titles} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
