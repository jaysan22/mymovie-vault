import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Play,
  Plus,
  RotateCcw,
  Tv,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { CardFace } from "@/components/party/swipe-deck";
import { usePreview, usePreviewQuery, WatchOptions } from "@/components/title-preview";
import { cn } from "@/lib/utils";
import { posterUrl, titleKey } from "@/lib/titles";
import { cardFromDiscover, cardFromTitle, type PartyCard } from "@/lib/party";
import { servicesFor, watchUrl } from "@/lib/services";
import { useSettings } from "@/hooks/use-settings";
import {
  MOODS,
  TIMES,
  fitsMood,
  tonightPool,
  weightedOrder,
  type MoodId,
  type TimeId,
  type TonightFilters,
} from "@/lib/tonight";
import { useQuickAdd, useTitlesQuery, useUpdateTitle } from "@/hooks/use-titles-store";
import { useSuggestions } from "@/hooks/use-discover";

export const Route = createFileRoute("/tonight")({
  head: () => ({
    meta: [
      { title: "Tonight — MovieVault" },
      {
        name: "description",
        content: "Pick a mood and a time, then swipe through what fits from your own watchlist.",
      },
    ],
  }),
  component: Tonight,
});

const STORAGE_KEY = "mv:tonight:v2";
// Mood + time, and whether to only show titles on your own services
// (which services those are is set once, in Settings).
type Filters = { mood: MoodId; time: TimeId; onlyMine: boolean };
const DEFAULT_FILTERS: Filters = { mood: "any", time: "any", onlyMine: false };

function loadFilters(): Filters {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return raw ? { ...DEFAULT_FILTERS, ...raw } : DEFAULT_FILTERS;
  } catch {
    return DEFAULT_FILTERS;
  }
}

// A card in the deck: either from your watchlist, or a suggestion you could add.
type DeckItem = { card: PartyCard; titleId?: string };

function Tonight() {
  const { data: titles = [], isPending } = useTitlesQuery();
  const suggestions = useSuggestions();
  const update = useUpdateTitle();
  const quickAdd = useQuickAdd();
  const preview = usePreview();
  const { services: myServices } = useSettings();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [vaultItems, setVaultItems] = useState<DeckItem[]>([]);
  const [suggestedItems, setSuggestedItems] = useState<DeckItem[]>([]);
  const [index, setIndex] = useState(0);
  const [watchFor, setWatchFor] = useState<PartyCard | null>(null);

  // Remember filters between visits (after mount, to avoid SSR mismatch).
  useEffect(() => setFilters(loadFilters()), []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
    } catch {
      /* private mode etc. */
    }
  }, [filters]);

  const watchlistCount = useMemo(
    () => titles.filter((t) => t.status === "Watchlist" && !t._pending).length,
    [titles],
  );
  const inVault = useMemo(() => new Set(titles.map(titleKey)), [titles]);

  const mine = (card: PartyCard) => servicesFor(card.streaming).some((s) => myServices.includes(s));

  // Build the deck when the filters change (not on every library change, so
  // "Let's watch" or adding a suggestion doesn't reshuffle what you're looking at).
  useEffect(() => {
    if (isPending) return;
    const f: TonightFilters = {
      mood: filters.mood,
      time: filters.time,
      services: filters.onlyMine ? myServices : [],
    };
    const items = weightedOrder(tonightPool(titles, f)).map((t) => ({
      card: cardFromTitle(t),
      titleId: t.id,
    }));
    // Titles you can watch on your own services come first (nothing is hidden).
    setVaultItems([...items.filter((i) => mine(i.card)), ...items.filter((i) => !mine(i.card))]);
    setIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, isPending, myServices.join()]);

  // Suggestions arrive a moment later; they go after your own titles.
  useEffect(() => {
    if (suggestions.isPending) return;
    setSuggestedItems(
      suggestions.items
        .filter((d) => fitsMood(filters.mood, d.genres))
        .slice(0, 20)
        .map((d) => ({ card: cardFromDiscover(d) })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.mood, suggestions.isPending]);

  const deck = useMemo(() => [...vaultItems, ...suggestedItems], [vaultItems, suggestedItems]);
  const current = deck[index];

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  function letsWatch(item: DeckItem) {
    const { card } = item;
    if (item.titleId) {
      update.mutate({ id: item.titleId, patch: { status: "Watching" } });
      toast.success(`Enjoy “${card.title}”`, { description: "Moved to Watching." });
    }
    // One obvious place to watch it: go straight there. Otherwise, show the options.
    const where = servicesFor(card.streaming);
    const yours = where.filter((s) => myServices.includes(s));
    const pick = yours.length ? yours : where;
    if (pick.length === 1) {
      window.open(watchUrl(pick[0], card.title, card.year), "_blank", "noopener");
    } else {
      setWatchFor(card);
    }
  }

  return (
    <AppShell>
      <div className="relative overflow-hidden min-h-[calc(100svh-3.5rem)]">
        <AmbientGlow posterPath={current?.card.poster_path ?? null} />

        <div className="relative mx-auto max-w-[1100px] px-4 sm:px-6 py-5 md:py-10 grid gap-6 md:gap-10 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_400px] md:items-start">
          {/* ---- Filters ---- */}
          <section className="min-w-0 space-y-3 md:space-y-5 animate-rise">
            <div>
              <div className="hidden md:block text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Tonight
              </div>
              <h1 className="md:mt-1 text-xl md:text-4xl font-semibold tracking-tight">
                What are we watching?
              </h1>
            </div>

            <ChipRow label="Mood">
              {MOODS.map((m) => (
                <Chip key={m.id} active={filters.mood === m.id} onClick={() => set({ mood: m.id })}>
                  {m.label}
                </Chip>
              ))}
            </ChipRow>

            <ChipRow label="Time">
              {TIMES.map((t) => (
                <Chip key={t.id} active={filters.time === t.id} onClick={() => set({ time: t.id })}>
                  {t.label}
                </Chip>
              ))}
              <span className="mx-1 w-px shrink-0 self-stretch bg-border" />
              {myServices.length ? (
                <Chip
                  active={filters.onlyMine}
                  onClick={() => set({ onlyMine: !filters.onlyMine })}
                >
                  On my services
                </Chip>
              ) : (
                <Link
                  to="/settings"
                  className="inline-flex h-9 shrink-0 items-center rounded-full border border-dashed border-border px-3.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Set my services
                </Link>
              )}
            </ChipRow>

            <div className="hidden md:block text-xs text-muted-foreground mono">
              {vaultItems.length} of {watchlistCount} on your watchlist fit
              {suggestedItems.length ? ` · then ${suggestedItems.length} suggestions` : ""}
            </div>

            <PartyCta className="hidden md:flex" />
          </section>

          {/* ---- The deck ---- */}
          <section className="md:sticky md:top-20">
            {isPending ? (
              <Skeleton className="mx-auto h-[min(54svh,520px)] aspect-[2/3] rounded-3xl" />
            ) : !deck.length ? (
              <EmptyCard
                title={watchlistCount ? "Nothing fits those filters" : "Your watchlist is empty"}
                body={
                  watchlistCount
                    ? "Try another mood or a longer time."
                    : "Add a few titles with the search to get started."
                }
                action={
                  watchlistCount ? (
                    <button
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="h-10 px-4 rounded-lg border border-border text-sm hover:bg-surface-hover"
                    >
                      Reset filters
                    </button>
                  ) : null
                }
              />
            ) : (
              <SoloDeck
                items={deck}
                index={index}
                onIndex={setIndex}
                onTap={(card) => preview(card)}
                renderActions={(item) => {
                  const saved = inVault.has(item.card.key);
                  return item.titleId ? (
                    <button
                      onClick={() => letsWatch(item)}
                      className="h-12 flex-1 rounded-xl bg-primary text-primary-foreground font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
                    >
                      <Play className="w-4 h-4 fill-current" /> Let&apos;s watch
                    </button>
                  ) : saved ? (
                    <span className="h-12 flex-1 rounded-xl border border-emerald-400/30 text-emerald-300 inline-flex items-center justify-center gap-2 text-sm">
                      <Check className="w-4 h-4" /> In your vault
                    </span>
                  ) : (
                    <button
                      onClick={() => void quickAdd(item.card)}
                      className="h-12 flex-1 rounded-xl bg-primary text-primary-foreground font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
                    >
                      <Plus className="w-4 h-4" /> Add to vault
                    </button>
                  );
                }}
                renderLinks={(item) => (
                  <>
                    <button
                      onClick={() => preview(item.card)}
                      className="inline-flex items-center gap-1.5 hover:text-foreground"
                    >
                      <Info className="w-3.5 h-3.5" /> Details
                    </button>
                    <button
                      onClick={() => setWatchFor(item.card)}
                      className="inline-flex items-center gap-1.5 hover:text-foreground"
                    >
                      <Tv className="w-3.5 h-3.5" /> Where to watch
                    </button>
                  </>
                )}
              />
            )}
          </section>

          <PartyCta className="md:hidden" />
        </div>
      </div>

      <Drawer open={!!watchFor} onOpenChange={(o) => !o && setWatchFor(null)}>
        <DrawerContent className="mx-auto max-w-lg border-white/10 bg-surface">
          {watchFor && <WatchSheet card={watchFor} />}
        </DrawerContent>
      </Drawer>
    </AppShell>
  );
}

// ---------- The swipeable deck ----------

const SWIPE_X = 90;
const FLY_MS = 240;

// A carousel you swipe through: left or right both just move on.
function SoloDeck({
  items,
  index,
  onIndex,
  onTap,
  renderActions,
  renderLinks,
}: {
  items: DeckItem[];
  index: number;
  onIndex: (i: number) => void;
  onTap: (card: PartyCard) => void;
  renderActions: (item: DeckItem) => React.ReactNode;
  renderLinks: (item: DeckItem) => React.ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flying, setFlying] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(0);
  const item = items[index];
  const done = index >= items.length;

  const go = useCallback(
    (dir: 1 | -1, fromX = 0) => {
      if (flying) return;
      if (dir === -1) {
        if (index > 0) onIndex(index - 1);
        setDx(0);
        return;
      }
      if (done) return;
      navigator.vibrate?.(8);
      setFlying(true);
      setDx(fromX >= 0 ? 600 : -600);
      setTimeout(() => {
        onIndex(index + 1);
        setFlying(false);
        setDx(0);
      }, FLY_MS);
    },
    [flying, index, done, onIndex],
  );

  // Arrow keys on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") go(1, -1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  function onPointerDown(e: React.PointerEvent) {
    if (flying) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = e.clientX;
    moved.current = 0;
    setDragging(true);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (start.current == null) return;
    const x = e.clientX - start.current;
    moved.current = Math.max(moved.current, Math.abs(x));
    setDx(x);
  }
  function onPointerUp() {
    if (start.current == null) return;
    start.current = null;
    setDragging(false);
    if (moved.current < 6 && item) {
      setDx(0);
      onTap(item.card);
    } else if (Math.abs(dx) > SWIPE_X) go(1, dx);
    else setDx(0); // snap back
  }

  if (done) {
    return (
      <div className="mx-auto flex h-[min(54svh,520px)] aspect-[2/3] max-w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/10 bg-surface/50 p-6 text-center backdrop-blur animate-rise">
        <div className="font-semibold">That&apos;s everything</div>
        <p className="text-sm text-muted-foreground">
          You&apos;ve seen every title that fits. Try another mood, or go round again.
        </p>
        <button
          onClick={() => onIndex(0)}
          className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-surface-hover"
        >
          <RotateCcw className="h-4 w-4" /> Start over
        </button>
      </div>
    );
  }

  const next = items[index + 1];
  const fromVault = !!item.titleId;

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div className="relative h-[min(54svh,520px)] aspect-[2/3] max-w-full">
        {next && (
          <div
            className="absolute inset-0 transition-transform duration-300"
            style={{
              transform: `scale(${0.94 + Math.min(Math.abs(dx) / SWIPE_X, 1) * 0.06})`,
              opacity: 0.6 + Math.min(Math.abs(dx) / SWIPE_X, 1) * 0.4,
            }}
          >
            <CardFace card={next.card} />
          </div>
        )}
        <div
          key={item.card.key}
          role="group"
          aria-label={`${item.card.title}. Swipe for the next one, tap for details.`}
          className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing touch-pan-y animate-pop-in"
          style={{
            transform: `translateX(${dx}px) rotate(${dx / 22}deg)`,
            transition: dragging ? "none" : `transform ${FLY_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <CardFace card={item.card} />
          <span
            className={cn(
              "pointer-events-none absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] backdrop-blur",
              fromVault ? "bg-black/55 text-white/80" : "bg-primary/85 text-primary-foreground",
            )}
          >
            {fromVault ? "Your vault" : "Suggested"}
          </span>
        </div>
      </div>

      <div className="flex w-full max-w-[360px] items-center gap-2">
        <IconButton label="Previous" onClick={() => go(-1)} disabled={index === 0}>
          <ChevronLeft className="h-5 w-5" />
        </IconButton>
        {renderActions(item)}
        <IconButton label="Next" onClick={() => go(1, -1)}>
          <ChevronRight className="h-5 w-5" />
        </IconButton>
      </div>
      <div className="flex items-center gap-5 text-xs text-muted-foreground">
        {renderLinks(item)}
      </div>
      <div className="text-[11px] mono text-muted-foreground/70">
        {index + 1} / {items.length}
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-surface/80 text-muted-foreground backdrop-blur transition hover:text-foreground active:scale-95 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

// Where-to-watch sheet. Vault titles already know their services; for
// suggestions we look them up.
function WatchSheet({ card }: { card: PartyCard }) {
  const needsLookup = !card.streaming.length;
  const { data, isPending } = usePreviewQuery(needsLookup ? card : null);
  return (
    <div className="space-y-4 px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3">
      <DrawerTitle className="text-lg font-semibold tracking-tight">{card.title}</DrawerTitle>
      <WatchOptions
        title={card.title}
        year={card.year}
        streaming={needsLookup ? data?.streaming : card.streaming}
        loading={needsLookup && isPending}
        trailerKey={data?.trailer_key}
      />
    </div>
  );
}

// ---------- Small pieces ----------

// Big blurred copy of the current poster behind everything, very faint.
function AmbientGlow({ posterPath }: { posterPath: string | null }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {posterPath && (
        <img
          key={posterPath}
          src={posterUrl(posterPath, "w92") || ""}
          alt=""
          className="absolute left-1/2 top-0 h-[120%] w-[140%] -translate-x-1/2 object-cover blur-[100px] saturate-125 opacity-25 transition-opacity duration-700"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/75 to-background" />
    </div>
  );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="md:space-y-2">
      <div className="hidden md:block">
        <Label>{label}</Label>
      </div>
      <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:flex-wrap gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-9 shrink-0 rounded-full border px-3.5 text-xs transition-colors",
        active
          ? "border-primary/50 bg-primary/12 text-primary"
          : "border-border bg-surface/60 text-muted-foreground hover:text-foreground backdrop-blur",
      )}
    >
      {children}
    </button>
  );
}

function PartyCta({ className }: { className?: string }) {
  return (
    <Link
      to="/party"
      className={cn(
        "group flex items-center gap-3 rounded-2xl border border-white/10 bg-surface/60 p-4 backdrop-blur transition hover:border-white/20",
        className,
      )}
    >
      <Users className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Watching with friends?</div>
        <div className="text-xs text-muted-foreground">
          Party Swipe: everyone swipes, we find the match.
        </div>
      </div>
      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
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
      <div className="font-semibold">{title}</div>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <div className="mt-4 flex justify-center gap-2">
        {action}
        <Link
          to="/"
          className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium inline-flex items-center"
        >
          Find titles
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
