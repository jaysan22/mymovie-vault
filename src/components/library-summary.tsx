import { useMemo } from "react";
import { Clock, Eye, Film, Gauge, Tag, Tv, type LucideIcon } from "lucide-react";
import type { TitleListItem } from "@/lib/titles";

// A quick rundown of the whole library, between the poster rows on Home.
export function LibrarySummary({ titles }: { titles: TitleListItem[] }) {
  const year = new Date().getFullYear();
  const s = useMemo(() => {
    const list = titles.filter((t) => !t._pending);
    const queued = list.filter((t) => t.status === "Watchlist");
    const withPriority = list.filter((t) => t.priority != null);
    const genres = new Map<string, number>();
    list.forEach((t) => t.genres?.forEach((g) => genres.set(g, (genres.get(g) ?? 0) + 1)));
    // Only movies have a reliable runtime, so the hours are for movies.
    const minutes = queued
      .filter((t) => t.media_type === "movie")
      .reduce((sum, t) => sum + (t.runtime_minutes ?? 0), 0);
    return {
      movies: queued.filter((t) => t.media_type === "movie").length,
      shows: queued.filter((t) => t.media_type === "tv").length,
      watched: list.filter(
        (t) =>
          t.status === "Watched" && new Date(t.watched_at ?? t.updated_at).getFullYear() === year,
      ).length,
      priority: withPriority.length
        ? (
            withPriority.reduce((sum, t) => sum + (t.priority ?? 0), 0) / withPriority.length
          ).toFixed(1)
        : "–",
      genre: [...genres.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "–",
      hours: Math.round(minutes / 60),
    };
  }, [titles, year]);

  return (
    <section
      aria-label="Library summary"
      className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-3"
    >
      <Tile icon={Film} label="Movies to watch" value={s.movies} />
      <Tile icon={Tv} label="Shows to watch" value={s.shows} />
      <Tile icon={Eye} label={`Watched ${year}`} value={s.watched} />
      <Tile icon={Gauge} label="Avg priority" value={s.priority} />
      <Tile icon={Clock} label="Movie hours queued" value={`${s.hours}h`} />
      <Tile icon={Tag} label="Top genre" value={s.genre} text />
    </section>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  text,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  text?: boolean; // a word, not a number
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-border bg-surface/60 px-3 py-2.5">
      <div
        className={
          text ? "truncate text-sm font-medium leading-7" : "text-xl font-semibold leading-7 mono"
        }
      >
        {value}
      </div>
      {/* Number first, label under it (may wrap on phones rather than get cut off). */}
      <div className="mt-0.5 flex items-start gap-1.5 text-[11px] leading-tight text-muted-foreground">
        <Icon className="mt-px hidden h-3.5 w-3.5 shrink-0 sm:block" strokeWidth={1.75} />
        <span>{label}</span>
      </div>
    </div>
  );
}
