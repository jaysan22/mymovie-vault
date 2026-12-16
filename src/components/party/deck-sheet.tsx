import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { posterUrl, titleKey, type SearchHit } from "@/lib/titles";
import { searchTitlesFn } from "@/lib/titles.functions";
import {
  MAX_DECK,
  PICK_LIMITS,
  canRemove,
  cardFromHit,
  cardFromTitle,
  picksLeft,
  type Member,
  type PartyCard,
  type PartyState,
} from "@/lib/party";
import { useTitlesQuery } from "@/hooks/use-titles-store";
import { Avatar } from "@/components/party/party-ui";

// "The deck" sheet in the lobby: see every title, and (if allowed) add more
// from search or from your own watchlist.
export function DeckSheet({
  open,
  onOpenChange,
  state,
  me,
  isHost,
  onAdd,
  onRemove,
  onSetPicks,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  state: PartyState;
  me: Member;
  isHost: boolean;
  onAdd: (card: PartyCard) => void;
  onRemove: (key: string) => void;
  onSetPicks: (n: number) => void;
}) {
  const left = picksLeft(state, me.id);
  const picks = state.picksPerGuest ?? 0;
  const inDeck = useMemo(() => new Set(state.deck.map((c) => c.key)), [state.deck]);
  const full = state.deck.length >= MAX_DECK;
  // Hand-picked titles first (newest on top) so you can see what you just added.
  const shown = useMemo(
    () => [
      ...state.deck.filter((c) => c.added_by).reverse(),
      ...state.deck.filter((c) => !c.added_by),
    ],
    [state.deck],
  );

  const subtitle = isHost
    ? full
      ? "The deck is full."
      : "Search for anything, or add from your watchlist."
    : picks === 0
      ? "Only the host is adding titles this time."
      : left > 0
        ? `You can add ${left} more.`
        : `You've used your ${picks === 1 ? "pick" : `${picks} picks`}.`;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[90svh] max-w-lg border-white/10 bg-surface">
        <div className="space-y-6 overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <DrawerTitle className="text-lg font-semibold tracking-tight">The deck</DrawerTitle>
              <DrawerDescription className="mt-0.5 text-xs text-muted-foreground">
                {subtitle}
              </DrawerDescription>
            </div>
            <span className="shrink-0 text-xs mono text-muted-foreground">
              {state.deck.length} / {MAX_DECK}
            </span>
          </div>

          {isHost && (
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                Friends can add
              </h3>
              <div className="grid grid-cols-4 rounded-xl border border-border bg-background/40 p-1">
                {PICK_LIMITS.map((n) => (
                  <button
                    key={n}
                    onClick={() => onSetPicks(n)}
                    aria-pressed={picks === n}
                    className={cn(
                      "h-9 rounded-lg text-xs transition-colors",
                      picks === n
                        ? "bg-foreground/10 font-medium text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {n === 0 ? "Off" : `${n} each`}
                  </button>
                ))}
              </div>
            </section>
          )}

          {left > 0 && <AddTitles inDeck={inDeck} onAdd={onAdd} />}

          <section className="space-y-3">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              In the deck
            </h3>
            <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
              {shown.map((c) => (
                <div key={c.key} className="min-w-0 animate-pop-in">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-white/10 bg-background">
                    {c.poster_path ? (
                      <img
                        src={posterUrl(c.poster_path, "w185") || ""}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full place-items-center p-2 text-center text-[11px]">
                        {c.title}
                      </div>
                    )}
                    {c.added_by && (
                      <Avatar
                        member={c.added_by}
                        size="sm"
                        className="absolute bottom-1.5 left-1.5 backdrop-blur"
                      />
                    )}
                    {canRemove(state, me.id, c) && (
                      <button
                        onClick={() => onRemove(c.key)}
                        aria-label={`Remove ${c.title}`}
                        className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white/80 backdrop-blur hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 truncate text-[11px] text-foreground/85">{c.title}</div>
                  {c.added_by && (
                    <div className="truncate text-[10px] text-muted-foreground">
                      {c.added_by.id === me.id ? "Your pick" : `${c.added_by.name}'s pick`}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

// Search box, plus your own watchlist as quick picks while the box is empty.
function AddTitles({ inDeck, onAdd }: { inDeck: Set<string>; onAdd: (c: PartyCard) => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const search = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => searchTitlesFn({ data: { query: debounced } }) as Promise<SearchHit[]>,
    enabled: debounced.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });

  const { data: titles = [] } = useTitlesQuery();
  const mine = useMemo(
    () =>
      titles
        .filter((t) => t.status === "Watchlist" && !t._pending && !inDeck.has(titleKey(t)))
        .slice(0, 12),
    [titles, inDeck],
  );

  return (
    <section className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Add a movie or show…"
          aria-label="Search titles to add"
          className="h-11 w-full rounded-xl border border-border bg-background/60 pl-10 pr-3 text-base focus:border-primary/60 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </div>

      {q.trim() ? (
        <div className="space-y-1">
          {search.isPending && debounced ? (
            <Loader2 className="mx-auto my-3 h-4 w-4 animate-spin text-muted-foreground" />
          ) : (search.data ?? []).length === 0 && debounced ? (
            <p className="py-2 text-center text-xs text-muted-foreground">No matches.</p>
          ) : (
            (search.data ?? []).slice(0, 6).map((h) => {
              const added = inDeck.has(titleKey(h));
              return (
                <button
                  key={titleKey(h)}
                  disabled={added}
                  onClick={() => {
                    onAdd(cardFromHit(h));
                    setQ("");
                  }}
                  aria-label={added ? `${h.title} is in the deck` : `Add ${h.title} to the deck`}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-white/5 disabled:opacity-60"
                >
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-background">
                    {h.poster_path && (
                      <img
                        src={posterUrl(h.poster_path, "w92") || ""}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{h.title}</div>
                    <div className="text-[11px] mono text-muted-foreground">
                      {[h.year, h.media_type === "tv" ? "Series" : "Film"]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  {added ? (
                    <Check className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Plus className="h-4 w-4 text-primary" />
                  )}
                </button>
              );
            })
          )}
        </div>
      ) : mine.length > 0 ? (
        <div className="space-y-2">
          <div className="text-[11px] text-muted-foreground">From your watchlist</div>
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {mine.map((t) => (
              <button
                key={t.id}
                onClick={() => onAdd(cardFromTitle(t))}
                aria-label={`Add ${t.title} to the deck`}
                className="group w-[72px] shrink-0 text-left"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-white/10 bg-background">
                  {t.poster_path && (
                    <img
                      src={posterUrl(t.poster_path, "w185") || ""}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-primary backdrop-blur">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-1 truncate text-[10px] text-muted-foreground group-hover:text-foreground">
                  {t.title}
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
