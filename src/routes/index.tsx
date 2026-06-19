import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, queryOptions } from "@tanstack/react-query";
import { Film, Tv, Star, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { TitleSearch } from "@/components/title-search";
import { posterUrl, type Title } from "@/lib/titles";

const titlesQuery = queryOptions({
  queryKey: ["titles"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("titles")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Title[];
  },
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MovieVault — Your personal movie & show library" },
      { name: "description", content: "A dark, spreadsheet-style watchlist for movies and shows. Track ratings, streaming, and what's recommended by whom." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: titles = [] } = useQuery(titlesQuery);

  const moviesToWatch = titles.filter(t => t.media_type === "movie" && t.status === "Watchlist").length;
  const showsToWatch = titles.filter(t => t.media_type === "tv" && t.status === "Watchlist").length;
  const year = new Date().getFullYear();
  const watchedThisYear = titles.filter(t => t.status === "Watched" && new Date(t.updated_at).getFullYear() === year).length;
  const avgPriority = (() => {
    const arr = titles.filter(t => t.priority != null);
    if (!arr.length) return null;
    return (arr.reduce((s, t) => s + (t.priority ?? 0), 0) / arr.length).toFixed(1);
  })();
  const topGenre = (() => {
    const counts: Record<string, number> = {};
    titles.forEach(t => t.genres?.forEach(g => (counts[g] = (counts[g] ?? 0) + 1)));
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return entries[0]?.[0] ?? "—";
  })();

  const recent = titles.slice(0, 8);

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8 space-y-8">
        <section className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Your library</h1>
            <p className="text-sm text-muted-foreground mt-1">Search any movie or show. We pull posters, ratings and where to stream.</p>
          </div>
          <TitleSearch />
        </section>

        <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat icon={<Film className="w-4 h-4" />} label="Movies to watch" value={moviesToWatch} />
          <Stat icon={<Tv className="w-4 h-4" />} label="Shows to watch" value={showsToWatch} />
          <Stat icon={<Star className="w-4 h-4" />} label={`Watched ${year}`} value={watchedThisYear} />
          <Stat icon={<TrendingUp className="w-4 h-4" />} label="Avg priority" value={avgPriority ?? "—"} />
          <Stat icon={<Film className="w-4 h-4" />} label="Top genre" value={topGenre} small />
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Recently added</h2>
            <Link to="/library" className="text-xs text-primary hover:underline">Open library →</Link>
          </div>
          {recent.length === 0 ? (
            <div className="border border-dashed border-border rounded-md py-16 text-center text-sm text-muted-foreground">
              Empty. Search a title above to get started.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
              {recent.map(t => (
                <Link
                  key={t.id}
                  to="/title/$id"
                  params={{ id: t.id }}
                  className="group block"
                >
                  <div className="aspect-[2/3] bg-surface rounded-md overflow-hidden border border-border group-hover:border-primary/50 transition-colors">
                    {t.poster_path ? (
                      <img src={posterUrl(t.poster_path, "w342") || ""} alt="" className="w-full h-full object-cover" />
                    ) : null}
                  </div>
                  <div className="mt-1.5 text-xs truncate">{t.title}</div>
                  <div className="text-[10px] text-muted-foreground mono">{t.year ?? ""}</div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function Stat({ icon, label, value, small }: { icon: React.ReactNode; label: string; value: React.ReactNode; small?: boolean }) {
  return (
    <div className="bg-surface border border-border rounded-md p-3">
      <div className="flex items-center gap-1.5 text-muted-foreground text-xs">{icon}<span>{label}</span></div>
      <div className={small ? "mt-1 text-base font-medium truncate" : "mt-1 text-2xl font-semibold mono"}>{value}</div>
    </div>
  );
}
