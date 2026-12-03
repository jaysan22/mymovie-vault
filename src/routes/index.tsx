import { createFileRoute, Link } from "@tanstack/react-router";
import { Film, Tv, Star, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { TitleSearch } from "@/components/title-search";
import { TitleLink } from "@/components/title-link";
import { Skeleton } from "@/components/ui/skeleton";
import { SuggestedRow } from "@/components/suggested-row";
import { posterUrl } from "@/lib/titles";
import { useTitlesQuery } from "@/hooks/use-titles-store";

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
  const { data: titles = [], isPending } = useTitlesQuery();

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
      {/* Search first. On phones the stats move below "Recently added". */}
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-4 md:py-8 flex flex-col gap-6 md:gap-8">
        <section className="space-y-4">
          <div className="hidden md:block">
            <h1 className="text-2xl font-semibold tracking-tight">Your library</h1>
            <p className="text-sm text-muted-foreground mt-1">Search any movie or show. We pull posters, ratings and where to stream.</p>
          </div>
          <TitleSearch />
        </section>

        {/* Quick ways to decide what to watch. */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            to="/tonight"
            className="group relative overflow-hidden rounded-2xl border border-white/10 bg-surface p-4 transition active:scale-[0.98] hover:border-primary/40"
          >
            <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-primary/25 blur-2xl transition-opacity group-hover:opacity-80" />
            <div className="relative text-2xl">🍿</div>
            <div className="relative mt-2 font-semibold">Tonight</div>
            <div className="relative text-xs text-muted-foreground">Pick a mood, get one title</div>
          </Link>
          <Link
            to="/party"
            className="group relative overflow-hidden rounded-2xl border border-white/10 p-4 transition active:scale-[0.98] bg-[linear-gradient(135deg,rgba(228,176,98,0.16),rgba(244,114,182,0.16)_55%,rgba(192,132,252,0.18))]"
          >
            <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-fuchsia-400/25 blur-2xl" />
            <div className="relative text-2xl">🎉</div>
            <div className="relative mt-2 font-semibold">Party Swipe</div>
            <div className="relative text-xs text-muted-foreground">Swipe with friends, find the match</div>
          </Link>
        </section>

        <section className="order-3 md:order-none -mx-4 px-4 md:mx-0 md:px-0 flex md:grid md:grid-cols-5 gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
          {isPending ? (
            <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="aspect-[2/3]" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="border border-dashed border-border rounded-md py-16 text-center text-sm text-muted-foreground">
              Empty. Search a title above to get started.
            </div>
          ) : (
            <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
              {recent.map(t => (
                <TitleLink key={t.id} title={t} className="group block">
                  <div className="aspect-[2/3] bg-surface rounded-md overflow-hidden border border-border group-hover:border-primary/50 transition-colors">
                    {t.poster_path ? (
                      <img
                        src={posterUrl(t.poster_path, "w342") || ""}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="mt-1.5 text-xs truncate">{t.title}</div>
                  <div className="text-[10px] text-muted-foreground mono">{t.year ?? ""}</div>
                </TitleLink>
              ))}
            </div>
          )}
        </section>

        <div className="order-2 md:order-none">
          <SuggestedRow />
        </div>
      </div>
    </AppShell>
  );
}

function Stat({ icon, label, value, small }: { icon: React.ReactNode; label: string; value: React.ReactNode; small?: boolean }) {
  return (
    <div className="bg-surface border border-border rounded-md p-3 min-w-[132px] shrink-0 md:min-w-0">
      <div className="flex items-center gap-1.5 text-muted-foreground text-xs">{icon}<span>{label}</span></div>
      <div className={small ? "mt-1 text-base font-medium truncate" : "mt-1 text-2xl font-semibold mono"}>{value}</div>
    </div>
  );
}
