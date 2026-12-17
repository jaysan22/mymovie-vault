import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Coffee,
  Dices,
  Ghost,
  Heart,
  Laugh,
  Mountain,
  Orbit,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { CardFace } from "@/components/party/swipe-deck";
import { usePreview, usePreviewQuery, WatchOptions } from "@/components/title-preview";
import { cn } from "@/lib/utils";
import { posterUrl, titleKey } from "@/lib/titles";
import { cardFromDiscover, cardFromTitle, type PartyCard } from "@/lib/party";
import { servicesFor, watchUrl } from "@/lib/services";
import { MOODS, TIMES, fitsMood, weightedOrder, type MoodId, type TimeId } from "@/lib/tonight";
import { useQuickAdd, useTitlesQuery, useUpdateTitle } from "@/hooks/use-titles-store";
import { useSuggestions } from "@/hooks/use-discover";
import { useSettings } from "@/hooks/use-settings";
import { setTaste, tasteScore, useTaste, verdictOf } from "@/lib/taste";

export const Route = createFileRoute("/tonight")({
  head: () => ({
    meta: [
      { title: "Tonight — MovieVault" },
      {
        name: "description",
        content: "Answer a few quick questions and get one thing to watch tonight.",
      },
    ],
  }),
  component: Tonight,
});

// ---------- The questions ----------

type Media = "any" | "movie" | "tv";
type Source = "vault" | "mix" | "new";
type Era = "any" | "recent" | "2010s" | "2000s" | "classic";

type Answers = {
  mood: MoodId;
  genre: string | null; // a specific genre replaces the mood
  media: Media;
  time: TimeId;
  source: Source;
  // "More filters"
  minRating: number;
  era: Era;
  recBy: string | null;
  onlyMine: boolean;
};

const DEFAULTS: Answers = {
  mood: "any",
  genre: null,
  media: "any",
  time: "any",
  source: "mix",
  minRating: 0,
  era: "any",
  recBy: null,
  onlyMine: false,
};

const STORAGE_KEY = "mv:tonight:v3";

function loadAnswers(): Answers {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return raw ? { ...DEFAULTS, ...raw } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

// Each vibe gets its own colour and icon, so the grid is fun to scan.
const MOOD_STYLE: Record<MoodId, { icon: LucideIcon; tint: string; ink: string; short: string }> = {
  any: {
    icon: Dices,
    tint: "from-amber-400/25 to-orange-500/5",
    ink: "text-amber-300",
    short: "Surprise",
  },
  laugh: {
    icon: Laugh,
    tint: "from-yellow-300/25 to-lime-400/5",
    ink: "text-yellow-200",
    short: "Laugh",
  },
  thrill: {
    icon: Zap,
    tint: "from-orange-500/25 to-red-500/5",
    ink: "text-orange-300",
    short: "Thrill",
  },
  mind: {
    icon: Orbit,
    tint: "from-violet-500/30 to-indigo-500/5",
    ink: "text-violet-300",
    short: "Mind-bend",
  },
  feels: {
    icon: Heart,
    tint: "from-rose-400/25 to-pink-500/5",
    ink: "text-rose-300",
    short: "Feels",
  },
  scary: {
    icon: Ghost,
    tint: "from-emerald-500/20 to-teal-700/5",
    ink: "text-emerald-300",
    short: "Scary",
  },
  cozy: {
    icon: Coffee,
    tint: "from-amber-700/30 to-stone-500/5",
    ink: "text-amber-200",
    short: "Cozy",
  },
  epic: {
    icon: Mountain,
    tint: "from-sky-500/25 to-cyan-500/5",
    ink: "text-sky-300",
    short: "Epic",
  },
};

const ERAS: { id: Era; label: string; test: (y: number) => boolean }[] = [
  { id: "any", label: "Any year", test: () => true },
  { id: "recent", label: "Last 3 years", test: (y) => y >= new Date().getFullYear() - 3 },
  { id: "2010s", label: "2010s", test: (y) => y >= 2010 && y < 2020 },
  { id: "2000s", label: "2000s", test: (y) => y >= 2000 && y < 2010 },
  { id: "classic", label: "Before 2000", test: (y) => y < 2000 },
];

const RATINGS = [0, 6, 7, 8];

// Does a card fit the answers? Unknown data (no runtime, no year) never hides a title.
function fits(c: PartyCard, a: Answers, fromVault: boolean, myServices: string[]) {
  if (a.genre ? !c.genres.includes(a.genre) : !fitsMood(a.mood, c.genres)) return false;
  if (a.media !== "any" && c.media_type !== a.media) return false;
  const max = TIMES.find((t) => t.id === a.time)?.max;
  if (max && c.runtime_minutes && c.runtime_minutes > max) return false;
  if (a.minRating && c.rating != null && c.rating < a.minRating) return false;
  if (a.era !== "any" && c.year && !ERAS.find((e) => e.id === a.era)!.test(c.year)) return false;
  if (a.recBy && (!fromVault || c.recommended_by !== a.recBy)) return false;
  // We only know streaming for vault titles, so this filter is about those.
  if (a.onlyMine && fromVault && !servicesFor(c.streaming).some((s) => myServices.includes(s)))
    return false;
  return true;
}

// A card in the deck: from your watchlist (has titleId) or a new suggestion.
type DeckItem = { card: PartyCard; titleId?: string };

function Tonight() {
  const { data: titles = [], isPending } = useTitlesQuery();
  const suggestions = useSuggestions();
  const update = useUpdateTitle();
  const quickAdd = useQuickAdd();
  const preview = usePreview();
  const { services: myServices } = useSettings();
  const taste = useTaste();
  const [a, setA] = useState<Answers>(DEFAULTS);
  const [phase, setPhase] = useState<"ask" | "shuffle" | "deck">("ask");
  const [deck, setDeck] = useState<DeckItem[]>([]);
  const [index, setIndex] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [watchFor, setWatchFor] = useState<PartyCard | null>(null);

  useEffect(() => setA(loadAnswers()), []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(a));
    } catch {
      /* private mode */
    }
  }, [a]);
  const set = (patch: Partial<Answers>) => setA((x) => ({ ...x, ...patch }));

  const watchlist = useMemo(
    () => titles.filter((t) => t.status === "Watchlist" && !t._pending),
    [titles],
  );
  const inVault = useMemo(() => new Set(titles.map(titleKey)), [titles]);

  // Candidates for the current answers (cheap, so the count updates as you answer).
  const pools = useMemo(() => {
    // "Less like this" titles stay out; genres you liked or disliked nudge the order.
    const nope = new Set(taste.disliked.map((t) => t.key));
    const byTaste = <T extends { card: PartyCard }>(list: T[]) =>
      list
        .filter((i) => !nope.has(i.card.key))
        .map((i, n) => ({ i, n, s: tasteScore(i.card.genres, taste) }))
        .sort((x, y) => y.s - x.s || x.n - y.n)
        .map((x) => x.i);
    const onMine = (c: PartyCard) => servicesFor(c.streaming).some((s) => myServices.includes(s));
    const vault = weightedOrder(watchlist)
      .map((t) => ({ card: cardFromTitle(t), titleId: t.id }))
      .filter((i) => fits(i.card, a, true, myServices));
    // Titles on your own services first; nothing is hidden.
    const sorted = [
      ...vault.filter((i) => onMine(i.card)),
      ...vault.filter((i) => !onMine(i.card)),
    ];
    const fresh = byTaste(
      suggestions.items
        .filter((d) => !inVault.has(titleKey(d)))
        .map((d) => ({ card: cardFromDiscover(d) }))
        .filter((i) => fits(i.card, a, false, myServices)),
    ).slice(0, 25);
    return { vault: byTaste(sorted), fresh };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlist, suggestions.items, a, myServices.join(), taste]);

  function buildDeck(): DeckItem[] {
    if (a.source === "vault") return pools.vault;
    if (a.source === "new") return pools.fresh;
    // Mix: two of yours, then one new pick, and so on.
    const out: DeckItem[] = [];
    let v = 0;
    let f = 0;
    while (v < pools.vault.length || f < pools.fresh.length) {
      for (let k = 0; k < 2 && v < pools.vault.length; k++) out.push(pools.vault[v++]);
      if (f < pools.fresh.length) out.push(pools.fresh[f++]);
    }
    return out;
  }

  const readyCount =
    a.source === "vault"
      ? pools.vault.length
      : a.source === "new"
        ? pools.fresh.length
        : pools.vault.length + pools.fresh.length;

  function find() {
    const d = buildDeck();
    if (!d.length) {
      toast("Nothing fits those answers", {
        description: "Try a different vibe or fewer filters.",
      });
      return;
    }
    setDeck(d);
    setIndex(0);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setPhase(reduced ? "deck" : "shuffle");
    window.scrollTo({ top: 0 });
  }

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
    if (pick.length === 1)
      window.open(watchUrl(pick[0], card.title, card.year), "_blank", "noopener");
    else setWatchFor(card);
  }

  // Genres to pick from: whatever is in your watchlist and suggestions, most common first.
  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    [...watchlist.map((t) => t.genres ?? []), ...suggestions.items.map((d) => d.genres)].forEach(
      (gs) => gs.forEach((g) => counts.set(g, (counts.get(g) ?? 0) + 1)),
    );
    return [...counts.entries()]
      .sort((x, y) => y[1] - x[1])
      .map(([g]) => g)
      .slice(0, 16);
  }, [watchlist, suggestions.items]);

  const recommenders = useMemo(
    () => [...new Set(watchlist.map((t) => t.recommended_by).filter(Boolean) as string[])].sort(),
    [watchlist],
  );

  const extraCount =
    Number(!!a.minRating) + Number(a.era !== "any") + Number(!!a.recBy) + Number(a.onlyMine);

  const current = deck[index];

  return (
    <AppShell>
      <div className="relative overflow-hidden min-h-[calc(100svh-3.5rem)]">
        <AmbientGlow posterPath={phase === "deck" ? (current?.card.poster_path ?? null) : null} />

        <div className="relative mx-auto max-w-2xl px-4 sm:px-6 py-5 md:py-10">
          {phase === "ask" ? (
            <div className="space-y-6 animate-rise">
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                  Tonight
                </div>
                <h1 className="mt-1 text-2xl md:text-4xl font-semibold tracking-tight">
                  What are we watching?
                </h1>
              </div>

              {/* 1. Vibe, or a specific genre */}
              <Question title="What's the vibe?">
                <div className="grid grid-cols-4 gap-2">
                  {MOODS.map((m) => {
                    const st = MOOD_STYLE[m.id];
                    const active = !a.genre && a.mood === m.id;
                    const Icon = st.icon;
                    return (
                      <button
                        key={m.id}
                        onClick={() => set({ mood: m.id, genre: null })}
                        aria-pressed={active}
                        aria-label={m.label}
                        className={cn(
                          "relative flex aspect-[5/4] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border bg-gradient-to-br transition-all active:scale-95",
                          st.tint,
                          active
                            ? "border-white/40 scale-[1.03] shadow-[0_8px_30px_-12px_rgba(255,255,255,0.35)]"
                            : "border-white/5 opacity-70 hover:opacity-100",
                        )}
                      >
                        <Icon className={cn("h-5 w-5 md:h-6 md:w-6", st.ink)} strokeWidth={1.75} />
                        <span className="text-[11px] md:text-xs font-medium">
                          <span className="md:hidden">{st.short}</span>
                          <span className="hidden md:inline">{m.label}</span>
                        </span>
                        {active && (
                          <Check className="absolute right-1.5 top-1.5 h-3 w-3 text-white/80" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {genres.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] text-muted-foreground">…or a specific genre</div>
                    <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:flex-wrap gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {genres.map((g) => (
                        <Chip
                          key={g}
                          active={a.genre === g}
                          onClick={() => set({ genre: a.genre === g ? null : g })}
                        >
                          {g}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}
              </Question>

              {/* 2 + 3. Movie or show, and how long */}
              <div className="grid gap-5 sm:grid-cols-2">
                <Question title="Movie or show?">
                  <Segmented
                    value={a.media}
                    onChange={(media) => set({ media })}
                    options={[
                      { id: "any", label: "Either" },
                      { id: "movie", label: "Movie" },
                      { id: "tv", label: "Show" },
                    ]}
                  />
                </Question>
                <Question title="How much time?">
                  <Segmented
                    value={a.time}
                    onChange={(time) => set({ time })}
                    options={[
                      { id: "short", label: "Under 90m" },
                      { id: "two", label: "Under 2h" },
                      { id: "any", label: "Any" },
                    ]}
                  />
                </Question>
              </div>

              {/* 4. Where from */}
              <Question title="Where from?">
                <Segmented
                  value={a.source}
                  onChange={(source) => set({ source })}
                  options={[
                    { id: "vault", label: "My vault" },
                    { id: "mix", label: "Mix it up" },
                    { id: "new", label: "New to me" },
                  ]}
                />
                <p className="text-[11px] text-muted-foreground">
                  {a.source === "vault"
                    ? "Only titles on your watchlist."
                    : a.source === "mix"
                      ? "Your watchlist, with new picks based on your vault mixed in."
                      : "Fresh picks based on what's in your vault."}
                </p>
              </Question>

              <div className="space-y-3 pt-1">
                <button
                  onClick={find}
                  disabled={isPending}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-base font-semibold text-primary-foreground shadow-[0_15px_40px_-15px_var(--color-primary)] transition active:scale-[0.98] disabled:opacity-60"
                >
                  <Clapperboard className="h-5 w-5" /> Find my movie
                </button>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <button
                    onClick={() => setMoreOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 hover:text-foreground"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    More filters{extraCount ? ` · ${extraCount}` : ""}
                  </button>
                  <span className="mono">
                    {isPending || suggestions.isPending ? "…" : `${readyCount} picks ready`}
                  </span>
                </div>
              </div>

              <PartyCta />
            </div>
          ) : phase === "shuffle" ? (
            <Shuffler
              posters={deck.map((d) => d.card.poster_path).filter(Boolean) as string[]}
              onDone={() => setPhase("deck")}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  onClick={() => setPhase("ask")}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-4 w-4" /> Change answers
                </button>
                <span className="truncate text-[11px] text-muted-foreground">{summary(a)}</span>
              </div>
              <SoloDeck
                items={deck}
                index={index}
                onIndex={setIndex}
                onRestart={() => setIndex(0)}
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
                onTap={(item) => preview(item.card)}
                renderLinks={(item, next) => <TasteButtons card={item.card} onLess={next} />}
              />
            </div>
          )}
        </div>
      </div>

      {/* More filters: everything else, kept off the main screen */}
      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent className="mx-auto max-h-[88svh] max-w-lg border-white/10 bg-surface">
          <div className="space-y-5 overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3">
            <div className="flex items-center justify-between">
              <DrawerTitle className="text-lg font-semibold">More filters</DrawerTitle>
              <button
                onClick={() => set({ minRating: 0, era: "any", recBy: null, onlyMine: false })}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
            <FilterGroup title="Rating">
              {RATINGS.map((r) => (
                <Chip key={r} active={a.minRating === r} onClick={() => set({ minRating: r })}>
                  {r ? `★ ${r}+` : "Any"}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="Released">
              {ERAS.map((e) => (
                <Chip key={e.id} active={a.era === e.id} onClick={() => set({ era: e.id })}>
                  {e.label}
                </Chip>
              ))}
            </FilterGroup>
            {recommenders.length > 0 && (
              <FilterGroup title="Recommended by">
                {recommenders.map((r) => (
                  <Chip
                    key={r}
                    active={a.recBy === r}
                    onClick={() => set({ recBy: a.recBy === r ? null : r })}
                  >
                    {r}
                  </Chip>
                ))}
              </FilterGroup>
            )}
            <FilterGroup title="Streaming">
              {myServices.length ? (
                <Chip active={a.onlyMine} onClick={() => set({ onlyMine: !a.onlyMine })}>
                  Only on my services
                </Chip>
              ) : (
                <Link
                  to="/settings"
                  className="text-xs text-primary hover:underline"
                  onClick={() => setMoreOpen(false)}
                >
                  Set your services in Settings →
                </Link>
              )}
            </FilterGroup>
            <button
              onClick={() => setMoreOpen(false)}
              className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground"
            >
              Show {readyCount} picks
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={!!watchFor} onOpenChange={(o) => !o && setWatchFor(null)}>
        <DrawerContent className="mx-auto max-w-lg border-white/10 bg-surface">
          {watchFor && <WatchSheet card={watchFor} />}
        </DrawerContent>
      </Drawer>
    </AppShell>
  );
}

function summary(a: Answers) {
  return [
    a.genre ?? MOODS.find((m) => m.id === a.mood)?.label,
    a.media === "movie" ? "Movies" : a.media === "tv" ? "Shows" : null,
    a.time !== "any" ? TIMES.find((t) => t.id === a.time)?.label : null,
    a.source === "vault" ? "My vault" : a.source === "new" ? "New to me" : "Mixed",
  ]
    .filter(Boolean)
    .join(" · ");
}

// ---------- The reveal: posters flick past, slowing down, then the pick lands ----------

function Shuffler({ posters, onDone }: { posters: string[]; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const pool = useMemo(() => posters.slice(0, 10), [posters]);

  useEffect(() => {
    if (pool.length < 2) {
      doneRef.current();
      return;
    }
    let n = 0;
    let delay = 70;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      n++;
      setStep(n);
      delay *= 1.16;
      t = delay > 260 ? setTimeout(() => doneRef.current(), 260) : setTimeout(tick, delay);
    };
    t = setTimeout(tick, delay);
    return () => clearTimeout(t);
  }, [pool]);

  // Cycles backwards through the pool so the final frame lines up with pick #1.
  const src = pool.length ? pool[(pool.length - (step % pool.length)) % pool.length] : null;
  return (
    <div className="flex min-h-[70svh] flex-col items-center justify-center gap-5">
      <div className="relative h-[min(52svh,480px)] aspect-[2/3] overflow-hidden rounded-3xl border border-white/10 bg-surface shadow-2xl">
        {src && (
          <img
            src={posterUrl(src, "w342") || ""}
            alt=""
            className="h-full w-full object-cover brightness-75"
          />
        )}
      </div>
      <div className="text-sm text-muted-foreground animate-pulse">Finding your movie…</div>
    </div>
  );
}

// ---------- The deck: swipe left for the next pick, right to go back ----------

const SWIPE_X = 90;
const FLY_MS = 240;

function SoloDeck({
  items,
  index,
  onIndex,
  onRestart,
  onTap,
  renderActions,
  renderLinks,
}: {
  items: DeckItem[];
  index: number;
  onIndex: (i: number) => void;
  onRestart: () => void;
  onTap: (item: DeckItem) => void;
  renderActions: (item: DeckItem) => React.ReactNode;
  renderLinks: (item: DeckItem, next: () => void) => React.ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [flying, setFlying] = useState(false);
  const start = useRef<{ x: number; y: number; t: number; moved: number } | null>(null);
  const done = index >= items.length;

  const go = useCallback(
    (dir: 1 | -1) => {
      if (flying) return;
      if ((dir === -1 && index === 0) || (dir === 1 && done)) {
        setDx(0);
        return;
      }
      navigator.vibrate?.(8);
      setFlying(true);
      // Next: the card leaves to the left. Back: it leaves to the right.
      setDx(dir === 1 ? -600 : 600);
      setTimeout(() => {
        onIndex(index + dir);
        setFlying(false);
        setDx(0);
      }, FLY_MS);
    },
    [flying, index, done, onIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  function onPointerDown(e: React.PointerEvent) {
    if (flying) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, t: Date.now(), moved: 0 };
    setDragging(true);
  }
  function onPointerMove(e: React.PointerEvent) {
    const st = start.current;
    if (st == null) return;
    st.moved = Math.max(st.moved, Math.hypot(e.clientX - st.x, e.clientY - st.y));
    let x = e.clientX - st.x;
    if (x > 0 && index === 0) x *= 0.25; // nothing before the first pick: resist
    setDx(x);
  }
  function onPointerUp() {
    const st = start.current;
    if (st == null) return;
    start.current = null;
    setDragging(false);
    // A real tap (barely moved, quick) opens details; anything else is a swipe.
    if (st.moved < 8 && Date.now() - st.t < 400) {
      setDx(0);
      onTap(items[index]);
      return;
    }
    if (dx < -SWIPE_X) go(1);
    else if (dx > SWIPE_X && index > 0) go(-1);
    else setDx(0); // snap back
  }

  if (done) {
    return (
      <div className="mx-auto flex h-[min(54svh,520px)] aspect-[2/3] max-w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/10 bg-surface/50 p-6 text-center backdrop-blur animate-rise">
        <div className="font-semibold">That&apos;s everything</div>
        <p className="text-sm text-muted-foreground">
          You&apos;ve seen every pick for these answers. Change them, or go round again.
        </p>
        <button
          onClick={onRestart}
          className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-surface-hover"
        >
          <RotateCcw className="h-4 w-4" /> Start over
        </button>
      </div>
    );
  }

  const item = items[index];
  // Peek at the card you'd land on: the next one, or the previous when dragging right.
  const peek = dx > 0 ? items[index - 1] : items[index + 1];
  const fromVault = !!item.titleId;
  const amt = Math.min(Math.abs(dx) / SWIPE_X, 1);

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div className="relative h-[min(54svh,520px)] aspect-[2/3] max-w-full">
        {peek && (
          <div
            className="absolute inset-0"
            style={{ transform: `scale(${0.94 + amt * 0.06})`, opacity: 0.45 + amt * 0.55 }}
          >
            <CardFace card={peek.card} />
          </div>
        )}
        <div
          key={item.card.key}
          role="group"
          aria-label={`${item.card.title}. Tap for details. Swipe left for the next pick, right to go back.`}
          className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing touch-pan-y"
          style={{
            transform: `translateX(${dx}px) rotate(${dx / 24}deg)`,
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
              index === 0
                ? "bg-primary/90 text-primary-foreground"
                : fromVault
                  ? "bg-black/55 text-white/80"
                  : "bg-violet-500/80 text-white",
            )}
          >
            {index === 0 ? "Top pick" : fromVault ? "Your vault" : "New for you"}
          </span>
        </div>
      </div>

      <div className="flex w-full max-w-[360px] items-center gap-2">
        <IconButton label="Previous" onClick={() => go(-1)} disabled={index === 0}>
          <ChevronLeft className="h-5 w-5" />
        </IconButton>
        {renderActions(item)}
        <IconButton label="Next" onClick={() => go(1)}>
          <ChevronRight className="h-5 w-5" />
        </IconButton>
      </div>
      <div className="flex items-center gap-5 text-xs text-muted-foreground">
        {renderLinks(item, () => go(1))}
      </div>
      <div className="text-[11px] text-muted-foreground/70">
        {index === 0
          ? "Tap the poster for details. Swipe left for the next best."
          : `Pick ${index + 1} of ${items.length}`}
      </div>
    </div>
  );
}

// Quiet feedback for recommendations. "Less like this" also moves you on.
function TasteButtons({ card, onLess }: { card: PartyCard; onLess: () => void }) {
  const taste = useTaste();
  const v = verdictOf(taste, card.key);
  const base =
    "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs transition active:scale-95";
  return (
    <>
      <button
        onClick={() => {
          setTaste(card, v === "dislike" ? null : "dislike");
          if (v !== "dislike") {
            toast("Fewer like this", {
              action: { label: "Undo", onClick: () => setTaste(card, null) },
            });
            onLess();
          }
        }}
        aria-pressed={v === "dislike"}
        className={cn(
          base,
          v === "dislike" ? "bg-rose-400/10 text-rose-300" : "hover:text-foreground",
        )}
      >
        <ThumbsDown className="h-3.5 w-3.5" /> Less like this
      </button>
      <button
        onClick={() => {
          setTaste(card, v === "like" ? null : "like");
        }}
        aria-pressed={v === "like"}
        className={cn(
          base,
          v === "like" ? "bg-emerald-400/10 text-emerald-300" : "hover:text-foreground",
        )}
      >
        <ThumbsUp className={cn("h-3.5 w-3.5", v === "like" && "fill-current")} /> More like this
      </button>
    </>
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

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
}) {
  return (
    <div
      className="grid rounded-xl border border-border bg-surface/70 p-1 backdrop-blur"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={cn(
            "h-9 rounded-lg text-xs transition-colors",
            value === o.id
              ? "bg-foreground/10 text-foreground font-medium"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{title}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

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
        "h-8 shrink-0 rounded-full border px-3 text-xs transition-colors",
        active
          ? "border-primary/50 bg-primary/12 text-primary"
          : "border-border bg-surface/60 text-muted-foreground hover:text-foreground backdrop-blur",
      )}
    >
      {children}
    </button>
  );
}

function PartyCta() {
  return (
    <Link
      to="/party"
      className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-surface/60 p-4 backdrop-blur transition hover:border-white/20"
    >
      <Users className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Watching with friends?</div>
        <div className="text-xs text-muted-foreground">
          Party Swipe: everyone votes, the points decide.
        </div>
      </div>
      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
