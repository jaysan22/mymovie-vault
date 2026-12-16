import { useMemo } from "react";
import { Clock, Eye, Film, Tag, Tv, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TitleListItem } from "@/lib/titles";

// A quick rundown of the whole library on Home. Five tiles: on phones that's
// two columns with Top genre on its own row (the uneven look is on purpose).
export function LibrarySummary({
  titles,
  className,
}: {
  titles: TitleListItem[];
  className?: string;
}) {
  const year = new Date().getFullYear();
  const s = useMemo(() => {
    const list = titles.filter((t) => !t._pending);
    const queued = list.filter((t) => t.status === "Watchlist");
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
      genre: [...genres.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "–",
      hours: Math.round(minutes / 60),
    };
  }, [titles, year]);

  return (
    <section
      aria-label="Library summary"
      className={cn("grid grid-cols-2 gap-2 md:grid-cols-5 md:gap-3", className)}
    >
      <Tile icon={Film} label="Movies to watch" value={s.movies} />
      <Tile icon={Tv} label="Shows to watch" value={s.shows} />
      <Tile icon={Eye} label={`Watched ${year}`} value={s.watched} />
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
    <div className="min-w-0 rounded-lg border border-border bg-surface/60 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        <span className="truncate">{label}</span>
      </div>
      <div
        className={
          text
            ? "mt-1 truncate text-sm font-medium leading-7"
            : "mt-1 text-xl font-semibold leading-7 mono"
        }
      >
        {value}
      </div>
    </div>
  );
}
