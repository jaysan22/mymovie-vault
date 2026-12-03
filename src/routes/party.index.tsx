import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Compass,
  Heart,
  Library,
  Loader2,
  Share2,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { PartyBackdrop, gradientText } from "@/components/party/party-ui";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { readLocal } from "@/lib/titles-local";
import type { TitleListItem } from "@/lib/titles";
import { MOODS, fitsMood, matchesFilters, type MoodId } from "@/lib/tonight";
import {
  cardFromDiscover,
  cardFromTitle,
  loadMe,
  newCode,
  normalizeCode,
  saveHostState,
  shuffle,
  type PartyCard,
} from "@/lib/party";
import { useTitlesQuery } from "@/hooks/use-titles-store";
import { useSuggestions, useTrending } from "@/hooks/use-discover";

export const Route = createFileRoute("/party/")({
  head: () => ({
    meta: [
      { title: "Party Swipe — MovieVault" },
      {
        name: "description",
        content:
          "Can't agree on what to watch? Everyone swipes on their own phone. When everyone says yes, it's a match.",
      },
    ],
  }),
  component: PartyHome,
});

type Source = "watchlist" | "suggested" | "trending";

function PartyHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: library = [] } = useTitlesQuery();
  const suggestions = useSuggestions();
  const trending = useTrending();

  const watchlist = useMemo(
    () => library.filter((t) => t.status === "Watchlist" && !t._pending),
    [library],
  );
  // Which sources to mix into the deck. Default: your vault if it has enough,
  // plus suggestions (or trending when there's no library yet).
  const [picked, setPicked] = useState<Set<Source> | null>(null);
  const sources: Set<Source> =
    picked ??
    new Set<Source>(
      watchlist.length >= 5
        ? ["watchlist", "suggested"]
        : library.length
          ? ["suggested"]
          : ["trending"],
    );
  const toggle = (id: Source) => {
    const next = new Set(sources);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };
  const [mood, setMood] = useState<MoodId>("any");
  const [size, setSize] = useState<10 | 20>(10);
  const [creating, setCreating] = useState(false);
  const [joinCode, setJoinCode] = useState("");

  // Synopses aren't in the light list query; fetch them for the chosen cards only.
  async function withOverviews(chosen: TitleListItem[]): Promise<PartyCard[]> {
    const ids = chosen.map((t) => t.id);
    let overviews = new Map<string, string | null>();
    try {
      if (user) {
        const { data } = await supabase.from("titles").select("id,synopsis").in("id", ids);
        overviews = new Map((data ?? []).map((r) => [r.id, r.synopsis]));
      } else {
        overviews = new Map(readLocal().map((r) => [r.id, r.synopsis]));
      }
    } catch {
      /* cards still work without synopses */
    }
    return chosen.map((t) => cardFromTitle(t, overviews.get(t.id) ?? null));
  }

  // One shuffled pool per source, then take from each in turn so the deck is a mix.
  async function buildDeck(): Promise<PartyCard[]> {
    const pools: PartyCard[][] = [];
    if (sources.has("watchlist")) {
      let pool = watchlist.filter((t) => matchesFilters(t, { mood, time: "any", services: [] }));
      if (pool.length < 3) pool = watchlist;
      // Favour what you're most excited about, but mix it up.
      const top = [...pool]
        .sort((a, b) => (b.priority ?? 5) - (a.priority ?? 5))
        .slice(0, size * 2);
      pools.push(await withOverviews(shuffle(top).slice(0, size)));
    }
    for (const id of ["suggested", "trending"] as const) {
      if (!sources.has(id)) continue;
      const items = (id === "suggested" ? suggestions.items : trending.data) ?? [];
      let pool = items.filter((d) => fitsMood(mood, d.genres));
      if (pool.length < 3) pool = items;
      pools.push(shuffle(pool.slice(0, size * 2)).map(cardFromDiscover));
    }
    const deck: PartyCard[] = [];
    const seen = new Set<string>();
    for (let i = 0; deck.length < size && pools.some((p) => i < p.length); i++) {
      for (const p of pools) {
        const c = p[i];
        if (c && !seen.has(c.key) && deck.length < size) {
          seen.add(c.key);
          deck.push(c);
        }
      }
    }
    return deck;
  }

  async function create() {
    setCreating(true);
    try {
      const deck = await buildDeck();
      if (deck.length < 2) {
        toast.error("Not enough titles for a party yet. Try adding Trending.");
        return;
      }
      const me = loadMe();
      const code = newCode();
      const label = [...sources]
        .map((s) => (s === "watchlist" ? "Vault" : s === "suggested" ? "Suggested" : "Trending"))
        .join(" + ");
      saveHostState(code, {
        hostId: me.id,
        deckLabel: label,
        phase: "lobby",
        deck,
        votes: {},
        createdAt: Date.now(),
      });
      navigate({ to: "/party/$code", params: { code } });
    } catch (e) {
      console.error(e);
      toast.error("Couldn't start the party. Try again.");
    } finally {
      setCreating(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const code = normalizeCode(joinCode);
    if (code.length >= 4) navigate({ to: "/party/$code", params: { code } });
  }

  const loading =
    (sources.has("suggested") && suggestions.isPending) ||
    (sources.has("trending") && trending.isPending);
  const canStart = sources.size > 0 && !loading;

  const options: {
    id: Source;
    icon: typeof Library;
    title: string;
    sub: string;
    disabled?: boolean;
  }[] = [
    {
      id: "watchlist",
      icon: Library,
      title: "My vault",
      sub: watchlist.length
        ? `${watchlist.length} titles on your watchlist`
        : "Your watchlist is empty",
      disabled: watchlist.length < 2,
    },
    ...(library.length
      ? [
          {
            id: "suggested" as const,
            icon: Compass,
            title: "Suggested for me",
            sub: "New picks based on your taste",
          },
        ]
      : []),
    {
      id: "trending",
      icon: TrendingUp,
      title: "Trending this week",
      sub: "What everyone's watching",
    },
  ];

  return (
    <AppShell>
      <div className="relative isolate">
        <PartyBackdrop />
        <div className="mx-auto max-w-lg space-y-8 px-4 py-8 md:py-12">
          {/* Hero */}
          <section className="text-center animate-rise">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-surface/70 text-primary backdrop-blur">
              <Users className="h-6 w-6" />
            </div>
            <h1
              className={`mt-3 text-4xl md:text-5xl font-black italic tracking-tight ${gradientText}`}
            >
              Party Swipe
            </h1>
            <p className="mx-auto mt-3 max-w-sm text-sm text-foreground/75">
              Can&apos;t agree on what to watch? Everyone swipes on their own phone. No app, no
              signup. When everyone says yes,{" "}
              <span className="text-foreground">it&apos;s a match.</span>
            </p>
          </section>

          {/* Join */}
          <form onSubmit={join} className="flex gap-2 animate-rise [animation-delay:80ms]">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeCode(e.target.value))}
              placeholder="Got a code?"
              aria-label="Party code"
              autoCapitalize="characters"
              autoComplete="off"
              className="h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-surface/80 px-4 text-lg mono uppercase tracking-[0.3em] placeholder:normal-case placeholder:tracking-normal placeholder:text-base placeholder:font-sans placeholder:text-muted-foreground backdrop-blur focus:border-primary/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={joinCode.length < 4}
              className="h-12 rounded-xl border border-white/15 bg-surface/80 px-5 text-sm font-medium backdrop-blur disabled:opacity-40"
            >
              Join
            </button>
          </form>

          {/* Host */}
          <section className="space-y-5 rounded-3xl border border-white/10 bg-surface/70 p-5 shadow-2xl backdrop-blur-xl animate-rise [animation-delay:160ms]">
            <h2 className="text-lg font-semibold">Host a party</h2>

            <div className="space-y-2">
              <Label>Deck · pick any</Label>
              <div className="grid gap-2">
                {options.map((o) => {
                  const active = sources.has(o.id) && !o.disabled;
                  const Icon = o.icon;
                  return (
                    <button
                      key={o.id}
                      disabled={o.disabled}
                      onClick={() => toggle(o.id)}
                      role="checkbox"
                      aria-checked={active}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3 text-left transition active:scale-[0.99] disabled:opacity-40",
                        active
                          ? "border-primary/50 bg-primary/10"
                          : "border-border bg-background/40 hover:bg-surface-hover",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-5 w-5 shrink-0",
                          active ? "text-primary" : "text-muted-foreground",
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm font-medium", active && "text-primary")}>
                          {o.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">{o.sub}</span>
                      </span>
                      <span
                        className={cn(
                          "grid h-5 w-5 place-items-center rounded-md border transition",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border",
                        )}
                      >
                        {active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Vibe</Label>
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMood(m.id)}
                    aria-pressed={mood === m.id}
                    className={cn(
                      "h-10 shrink-0 rounded-full border px-3 text-xs transition",
                      mood === m.id
                        ? "border-primary/60 bg-primary/15 text-primary"
                        : "border-border bg-background/40 text-muted-foreground",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Label>Cards</Label>
              <div className="grid grid-cols-2 rounded-lg border border-border bg-background/40 p-1">
                {([10, 20] as const).map((n) => (
                  <button
                    key={n}
                    onClick={() => setSize(n)}
                    className={cn(
                      "h-8 w-14 rounded-md text-xs mono transition",
                      size === n ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={create}
              disabled={creating || !canStart}
              className="group flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-400 to-fuchsia-500 text-base font-semibold text-black shadow-[0_15px_40px_-12px_rgba(244,114,182,0.7)] transition active:scale-[0.98] disabled:opacity-50"
            >
              {creating || loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  Start the party{" "}
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </section>

          {/* How it works */}
          <section className="grid grid-cols-3 gap-3 text-center animate-rise [animation-delay:240ms]">
            {(
              [
                [Share2, "Share the code"],
                [Users, "Everyone swipes"],
                [Heart, "Match = movie night"],
              ] as const
            ).map(([Icon, t]) => (
              <div
                key={t}
                className="rounded-2xl border border-white/5 bg-surface/50 p-3 backdrop-blur"
              >
                <Icon className="mx-auto h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
                <div className="mt-1.5 text-[11px] text-muted-foreground">{t}</div>
              </div>
            ))}
          </section>
        </div>
      </div>
    </AppShell>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{children}</div>
  );
}
