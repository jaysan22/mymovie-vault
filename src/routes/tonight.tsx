import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Info, Play, Shuffle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Confetti } from "@/components/confetti";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { fmtRuntime, posterUrl, streamingOf, type TitleListItem } from "@/lib/titles";
import { MOODS, TIMES, pickOne, tonightPool, type TonightFilters } from "@/lib/tonight";
import { useTitlesQuery, useUpdateTitle } from "@/hooks/use-titles-store";

export const Route = createFileRoute("/tonight")({
  head: () => ({
    meta: [
      { title: "Tonight — MovieVault" },
      {
        name: "description",
        content: "Pick a mood and a time. Get one thing to watch from your own watchlist.",
      },
    ],
  }),
  component: Tonight,
});

const STORAGE_KEY = "mv:tonight:v1";
const DEFAULT_FILTERS: TonightFilters = { mood: "any", time: "any", services: [] };

function loadFilters(): TonightFilters {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_FILTERS, ...JSON.parse(raw) } : DEFAULT_FILTERS;
  } catch {
    return DEFAULT_FILTERS;
  }
}

function Tonight() {
  const { data: titles = [], isPending } = useTitlesQuery();
  const update = useUpdateTitle();
  const [filters, setFilters] = useState<TonightFilters>(DEFAULT_FILTERS);
  const [pick, setPick] = useState<TitleListItem | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [burst, setBurst] = useState(0);

  // Remember filters between visits (after mount, to avoid SSR mismatch).
  useEffect(() => setFilters(loadFilters()), []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
    } catch {
      /* private mode etc. */
    }
  }, [filters]);

  const watchlist = useMemo(
    () => titles.filter((t) => t.status === "Watchlist" && !t._pending),
    [titles],
  );
  const pool = useMemo(() => tonightPool(titles, filters), [titles, filters]);

  // Services you actually have titles on, most common first.
  const services = useMemo(() => {
    const counts = new Map<string, { logo: string; n: number }>();
    watchlist.forEach((t) =>
      streamingOf(t).forEach((p) => {
        const c = counts.get(p.provider);
        counts.set(p.provider, { logo: p.logo, n: (c?.n ?? 0) + 1 });
      }),
    );
    return [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10);
  }, [watchlist]);

  // New pick when the filters change or the library first loads. Not on every
  // library change: "Let's watch" moves the pick out of the watchlist, and the
  // card should stay put while we celebrate.
  useEffect(() => {
    if (isPending) return;
    const next = pickOne(pool, new Set());
    setPick(next);
    setSeen(new Set(next ? [next.id] : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, isPending]);

  function another() {
    const next = pickOne(pool, seen);
    setPick(next);
    if (next) setSeen((s) => new Set(s).add(next.id));
  }

  function letsWatch() {
    if (!pick) return;
    update.mutate({ id: pick.id, patch: { status: "Watching" } });
    setBurst((b) => b + 1);
    toast.success(`Enjoy “${pick.title}” 🍿`, { description: "Moved to Watching." });
  }

  const set = (patch: Partial<TonightFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const toggleService = (name: string) =>
    set({
      services: filters.services.includes(name)
        ? filters.services.filter((s) => s !== name)
        : [...filters.services, name],
    });

  return (
    <AppShell>
      {burst > 0 && <Confetti burst={burst} />}
      <div className="relative overflow-hidden min-h-[calc(100vh-3.5rem)]">
        <AmbientGlow posterPath={pick?.poster_path ?? null} />

        <div className="relative mx-auto max-w-[1100px] px-4 sm:px-6 py-6 md:py-10 grid gap-8 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_400px] md:items-start">
          {/* ---- Filters ---- */}
          <section className="min-w-0 space-y-6 animate-rise">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-primary">
                <Sparkles className="w-3.5 h-3.5" /> Tonight
              </div>
              <h1 className="mt-2 text-3xl md:text-4xl font-semibold tracking-tight">
                What are we watching?
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                One pick from your own watchlist. Tap a mood, set your time.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Mood</Label>
              <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:grid md:grid-cols-4 gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {MOODS.map((m) => {
                  const active = filters.mood === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => set({ mood: m.id })}
                      aria-pressed={active}
                      className={cn(
                        "shrink-0 min-w-[108px] md:min-w-0 rounded-xl border px-3 py-3 text-left transition-all active:scale-[0.97]",
                        active
                          ? "border-primary/60 bg-primary/15 shadow-[0_0_0_1px_var(--color-primary)_inset]"
                          : "border-border bg-surface/70 hover:bg-surface-hover backdrop-blur",
                      )}
                    >
                      <div className="text-2xl leading-none">{m.emoji}</div>
                      <div
                        className={cn(
                          "mt-2 text-xs font-medium",
                          active ? "text-primary" : "text-foreground/85",
                        )}
                      >
                        {m.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Time</Label>
              <div className="grid grid-cols-3 rounded-xl border border-border bg-surface/70 p-1 backdrop-blur">
                {TIMES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => set({ time: t.id })}
                    aria-pressed={filters.time === t.id}
                    className={cn(
                      "h-10 rounded-lg text-xs font-medium transition-colors",
                      filters.time === t.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {services.length > 0 && (
              <div className="space-y-2">
                <Label>
                  Your services{" "}
                  <span className="normal-case tracking-normal text-muted-foreground/70">
                    (optional)
                  </span>
                </Label>
                <div className="flex flex-wrap gap-2">
                  {services.map(([name, { logo }]) => {
                    const active = filters.services.includes(name);
                    return (
                      <button
                        key={name}
                        onClick={() => toggleService(name)}
                        aria-pressed={active}
                        className={cn(
                          "h-10 pl-1.5 pr-3 rounded-full border inline-flex items-center gap-2 text-xs transition-colors",
                          active
                            ? "border-primary/60 bg-primary/15 text-primary"
                            : "border-border bg-surface/70 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <img
                          src={logo}
                          alt=""
                          width={28}
                          height={28}
                          loading="lazy"
                          className="w-7 h-7 rounded-full"
                        />
                        <span className="max-w-[160px] truncate">{name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="text-xs text-muted-foreground mono">
              {pool.length} of {watchlist.length} on your watchlist fit
            </div>

            <PartyCta className="hidden md:flex" />
          </section>

          {/* ---- The pick ---- */}
          <section className="md:sticky md:top-20">
            {isPending ? (
              <Skeleton className="aspect-[2/3] w-full rounded-2xl" />
            ) : !watchlist.length ? (
              <EmptyCard
                title="Your watchlist is empty"
                body="Add a few titles with the search, or start a Party Swipe with what's trending."
              />
            ) : !pick ? (
              <EmptyCard
                title="Nothing fits those filters"
                body="Try another mood or a longer time."
                action={
                  <button
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                    className="h-10 px-4 rounded-lg border border-border text-sm hover:bg-surface-hover"
                  >
                    Reset filters
                  </button>
                }
              />
            ) : (
              <PickCard
                t={pick}
                onAnother={another}
                onWatch={letsWatch}
                canShuffle={pool.length > 1}
              />
            )}
          </section>

          <PartyCta className="md:hidden" />
        </div>
      </div>
    </AppShell>
  );
}

function PickCard({
  t,
  onAnother,
  onWatch,
  canShuffle,
}: {
  t: TitleListItem;
  onAnother: () => void;
  onWatch: () => void;
  canShuffle: boolean;
}) {
  const streaming = streamingOf(t);
  const meta = [
    t.year,
    t.runtime_minutes ? fmtRuntime(t.runtime_minutes) : null,
    t.media_type === "tv" ? "Series" : "Film",
  ]
    .filter(Boolean)
    .join("  ·  ");

  return (
    <article
      key={t.id}
      className="animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-surface/80 backdrop-blur-xl shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]"
    >
      <div className="relative aspect-[2/3] max-h-[62vh] w-full overflow-hidden bg-background">
        {t.poster_path && (
          <img
            src={posterUrl(t.poster_path, "w500") || ""}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <div className="text-[11px] mono text-white/70">{meta}</div>
          <h2 className="mt-1 text-3xl font-semibold leading-tight tracking-tight text-white text-balance">
            {t.title}
          </h2>
          {t.genres?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {t.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/85 backdrop-blur"
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-4 mono">
            {t.imdb_rating != null && (
              <span>
                <span className="text-muted-foreground text-xs">IMDb </span>
                {t.imdb_rating}
              </span>
            )}
            {t.rotten_tomatoes != null && (
              <span>
                <span className="text-muted-foreground text-xs">RT </span>
                {t.rotten_tomatoes}%
              </span>
            )}
            <span>
              <span className="text-muted-foreground text-xs">Priority </span>
              <span className="text-primary">{t.priority ?? 5}</span>
            </span>
          </div>
          {streaming.length > 0 && (
            <div className="flex -space-x-1.5">
              {streaming.slice(0, 4).map((p) => (
                <img
                  key={p.provider}
                  src={p.logo}
                  alt={p.provider}
                  title={p.provider}
                  width={24}
                  height={24}
                  className="w-6 h-6 rounded-md ring-2 ring-surface"
                />
              ))}
            </div>
          )}
        </div>

        {t.recommended_by && (
          <div className="text-sm text-foreground/80">
            <span className="text-muted-foreground">Recommended by </span>
            {t.recommended_by}
          </div>
        )}

        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button
            onClick={onAnother}
            disabled={!canShuffle}
            className="h-12 px-4 rounded-xl border border-border bg-background/60 inline-flex items-center gap-2 text-sm hover:bg-surface-hover active:scale-[0.97] transition disabled:opacity-40"
          >
            <Shuffle className="w-4 h-4" /> Another
          </button>
          <button
            onClick={onWatch}
            className="h-12 rounded-xl bg-primary text-primary-foreground font-semibold inline-flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98] transition shadow-[0_10px_30px_-10px_var(--color-primary)]"
          >
            <Play className="w-4 h-4 fill-current" /> Let&apos;s watch
          </button>
        </div>
        <Link
          to="/title/$id"
          params={{ id: t.id }}
          className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <Info className="w-3.5 h-3.5" /> Details
        </Link>
      </div>
    </article>
  );
}

// Big blurred copy of the poster behind everything: each pick tints the page.
function AmbientGlow({ posterPath }: { posterPath: string | null }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {posterPath && (
        <img
          key={posterPath}
          src={posterUrl(posterPath, "w92") || ""}
          alt=""
          className="absolute left-1/2 top-0 h-[120%] w-[140%] -translate-x-1/2 object-cover blur-[90px] saturate-150 opacity-40 animate-glow transition-opacity duration-700"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-background/30 via-background/70 to-background" />
    </div>
  );
}

function PartyCta({ className }: { className?: string }) {
  return (
    <Link
      to="/party"
      className={cn(
        "group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-white/10 p-4",
        "bg-[linear-gradient(120deg,rgba(228,176,98,0.18),rgba(244,114,182,0.16),rgba(192,132,252,0.16))]",
        className,
      )}
    >
      <div className="text-3xl">🎉</div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Can&apos;t agree? Party Swipe</div>
        <div className="text-xs text-muted-foreground">
          Everyone swipes on their own phone. We find the match.
        </div>
      </div>
      <ArrowRight className="w-5 h-5 text-primary transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

function EmptyCard({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface/60 p-8 text-center backdrop-blur animate-rise">
      <div className="text-4xl">🍿</div>
      <div className="mt-3 font-semibold">{title}</div>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <div className="mt-4 flex justify-center gap-2">
        {action}
        <Link
          to="/party"
          className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium inline-flex items-center"
        >
          Party Swipe
        </Link>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{children}</div>
  );
}
