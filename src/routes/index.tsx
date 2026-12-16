import { useEffect, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { TitleSearch } from "@/components/title-search";
import { TitleLink } from "@/components/title-link";
import { Skeleton } from "@/components/ui/skeleton";
import { SuggestedRow } from "@/components/suggested-row";
import { PosterCard } from "@/components/poster-card";
import { LibrarySummary } from "@/components/library-summary";
import { cn } from "@/lib/utils";
import { STATUSES, posterUrl, statusClass, type Status, type TitleListItem } from "@/lib/titles";
import { useTitlesQuery, useUpdateTitle } from "@/hooks/use-titles-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MovieVault — Your personal movie & show library" },
      {
        name: "description",
        content:
          "A dark, spreadsheet-style watchlist for movies and shows. Track ratings, streaming, and what's recommended by whom.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: titles = [], isPending } = useTitlesQuery();
  const watching = titles.filter((t) => t.status === "Watching" && !t._pending);
  const recent = titles.slice(0, 16);
  // A quick add puts the new title first: slide back so you can see it.
  const recentRow = useRef<HTMLDivElement>(null);
  const newest = recent[0]?.id;
  useEffect(() => {
    recentRow.current?.scrollTo({ left: 0, behavior: "smooth" });
  }, [newest]);

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-4 md:py-8 flex flex-col gap-6 md:gap-8">
        <section className="space-y-4">
          <div className="hidden md:block">
            <h1 className="text-2xl font-semibold tracking-tight">Your library</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Search any movie or show. We pull posters, ratings and where to stream.
            </p>
          </div>
          <TitleSearch />
        </section>

        {/* Phones: the summary sits right under search. Desktop keeps it between the rows. */}
        {titles.length > 0 && <LibrarySummary titles={titles} className="md:hidden" />}

        {watching.length > 0 && <CurrentlyWatching rows={watching} />}

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
              Recently added
            </h2>
            <Link to="/library" className="text-xs text-primary hover:underline">
              Open library →
            </Link>
          </div>
          {isPending ? (
            <div className="flex gap-2 sm:gap-3 overflow-hidden">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton
                  key={i}
                  className="w-[24vw] max-w-[140px] sm:w-[140px] md:w-[160px] sm:max-w-none aspect-[2/3] shrink-0"
                />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="border border-dashed border-border rounded-md py-16 text-center text-sm text-muted-foreground">
              Empty. Search a title above to get started.
            </div>
          ) : (
            // Same poster size and swipe as the rows on Browse.
            <div
              ref={recentRow}
              className="-mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 flex gap-2 sm:gap-3 overflow-x-auto pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {recent.map((t) => (
                <div key={t.id} className="snap-start">
                  <PosterCard title={t} />
                </div>
              ))}
            </div>
          )}
        </section>

        {titles.length > 0 && <LibrarySummary titles={titles} className="hidden md:grid" />}

        <SuggestedRow />
      </div>
    </AppShell>
  );
}

// What you're in the middle of. One line each; change the status in place.
function CurrentlyWatching({ rows }: { rows: TitleListItem[] }) {
  const update = useUpdateTitle();
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
        Currently watching
      </h2>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface/60 md:grid md:grid-cols-2 md:divide-y-0 md:gap-x-6 md:border-0 md:bg-transparent">
        {rows.slice(0, 6).map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2 md:px-0">
            <TitleLink title={t} className="flex min-w-0 flex-1 items-center gap-3">
              {t.poster_path ? (
                <img
                  src={posterUrl(t.poster_path, "w92") || ""}
                  alt=""
                  width={32}
                  height={48}
                  loading="lazy"
                  className="h-12 w-8 shrink-0 rounded-sm object-cover"
                />
              ) : (
                <div className="h-12 w-8 shrink-0 rounded-sm bg-background" />
              )}
              <div className="min-w-0">
                <div className="truncate text-sm">{t.title}</div>
                <div className="text-[11px] mono text-muted-foreground">
                  {t.media_type === "tv" ? "Show" : "Movie"}
                  {t.year ? ` · ${t.year}` : ""}
                </div>
              </div>
            </TitleLink>
            {/* A small label, with the phone's own picker invisibly on top of it. */}
            <label className="relative shrink-0">
              <span
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[11px]",
                  statusClass(t.status),
                )}
              >
                {t.status}
                <ChevronDown className="h-3 w-3 opacity-60" />
              </span>
              <select
                value={t.status}
                onChange={(e) =>
                  update.mutate({ id: t.id, patch: { status: e.target.value as Status } })
                }
                aria-label={`Status of ${t.title}`}
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
