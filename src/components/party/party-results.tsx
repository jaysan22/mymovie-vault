import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Heart, Meh, Plus, Star, X } from "lucide-react";
import { usePreview } from "@/components/title-preview";
import { Confetti } from "@/components/confetti";
import { cn } from "@/lib/utils";
import { posterUrl, titleKey } from "@/lib/titles";
import { tally, type CardResult, type Member, type PartyState } from "@/lib/party";
import { useQuickAdd, useTitlesQuery } from "@/hooks/use-titles-store";
import { Avatar, gradientText } from "@/components/party/party-ui";

export function PartyResults({
  state,
  members,
  isHost,
}: {
  state: PartyState;
  members: Member[];
  isHost: boolean;
}) {
  const quickAdd = useQuickAdd();
  const preview = usePreview();
  const { data: library = [] } = useTitlesQuery();
  const inVault = useMemo(() => new Set(library.map(titleKey)), [library]);

  // Everyone who voted, even if they've since left.
  const voterIds = useMemo(() => Object.keys(state.votes), [state.votes]);
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const rows = useMemo(() => tally(state, voterIds), [state, voterIds]);
  const winner = rows[0];
  const voters = voterIds.length;

  if (!winner || winner.score <= 0) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center animate-rise">
        <h2 className="text-2xl font-semibold">No clear winner this round</h2>
        <p className="text-sm text-muted-foreground">Tough crowd. Try a different deck or vibe.</p>
        <Link
          to="/party"
          className="inline-flex h-12 items-center rounded-xl bg-primary px-6 font-semibold text-primary-foreground"
        >
          New party
        </Link>
      </div>
    );
  }

  const addButton = (card: (typeof rows)[number]["card"], big = false) =>
    inVault.has(card.key) ? (
      <span
        className={cn(
          "inline-flex items-center gap-1 text-emerald-400/90",
          big ? "text-sm" : "text-xs",
        )}
      >
        <Check className="h-4 w-4" /> In your vault
      </span>
    ) : (
      <button
        onClick={() => void quickAdd(card)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 text-primary transition active:scale-95",
          big ? "h-10 px-4 text-sm font-medium" : "h-8 px-3 text-xs",
        )}
      >
        <Plus className="h-4 w-4" /> {big ? "Save to my vault" : "Vault"}
      </button>
    );

  return (
    <div className="mx-auto max-w-xl space-y-8 pb-10">
      <Confetti />
      {/* Winner */}
      <section className="text-center animate-rise">
        <div className="text-xs uppercase tracking-[0.25em] text-muted-foreground">
          Tonight&apos;s pick
        </div>
        <div className={`mt-1 text-4xl font-black italic tracking-tight ${gradientText}`}>
          {winner.match ? "Perfect match!" : "The crowd has spoken"}
        </div>
        <div className="relative mx-auto mt-6 w-[min(64vw,260px)] animate-pop-in">
          <div className="absolute -inset-5 rounded-[2rem] bg-gradient-to-br from-amber-400/40 via-rose-400/35 to-fuchsia-500/40 blur-2xl" />
          {winner.card.poster_path && (
            <button
              onClick={() => preview(winner.card)}
              aria-label={`Details for ${winner.card.title}`}
              className="relative block w-full active:scale-[0.98] transition"
            >
              <img
                src={posterUrl(winner.card.poster_path, "w500") || ""}
                alt=""
                className="aspect-[2/3] w-full rounded-2xl border border-white/20 object-cover shadow-2xl"
              />
            </button>
          )}
        </div>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight">{winner.card.title}</h2>
        <div className="mt-1 text-sm text-muted-foreground mono">
          {winner.score} pts · {winner.love.length + winner.yes.length}/{voters} in
          {winner.card.year ? ` · ${winner.card.year}` : ""}
        </div>
        <div className="mt-2 flex justify-center">
          <Counts r={winner} />
        </div>
        <div className="mt-3 flex justify-center -space-x-2">
          {[...winner.love, ...winner.yes].map((id) => {
            const m = byId.get(id);
            return m ? <Avatar key={id} member={m} className="border-2 border-background" /> : null;
          })}
        </div>
        <div className="mt-4 flex justify-center">{addButton(winner.card, true)}</div>
      </section>

      {/* Full ranking */}
      <section className="space-y-2">
        <h3 className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Full results
        </h3>
        <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/70 backdrop-blur">
          {rows.map((r, i) => (
            <li
              key={r.card.key}
              className="flex items-center gap-3 px-3 py-2.5 animate-rise"
              style={{ animationDelay: `${i * 30}ms` }}
            >
              <div className="w-9 shrink-0 text-center">
                <div className="text-[10px] mono text-muted-foreground">#{i + 1}</div>
                <div
                  className={cn(
                    "text-sm font-semibold mono",
                    r.score > 0 ? "text-foreground" : "text-rose-400/80",
                  )}
                >
                  {r.score > 0 ? `+${r.score}` : r.score}
                </div>
              </div>
              <button
                onClick={() => preview(r.card)}
                aria-label={`Details for ${r.card.title}`}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                {r.card.poster_path ? (
                  <img
                    src={posterUrl(r.card.poster_path, "w92") || ""}
                    alt=""
                    loading="lazy"
                    className="h-[54px] w-9 shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="h-[54px] w-9 shrink-0 rounded bg-background" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {r.card.title}
                    {r.match && (
                      <span className="ml-1.5 rounded-full bg-emerald-400/15 px-1.5 py-0.5 align-middle text-[10px] text-emerald-300">
                        match
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <Counts r={r} />
                    <span className="flex -space-x-1.5">
                      {[...r.love, ...r.yes].slice(0, 5).map((id) => {
                        const m = byId.get(id);
                        return m ? (
                          <Avatar key={id} member={m} size="sm" className="border-background" />
                        ) : null;
                      })}
                    </span>
                  </div>
                </div>
              </button>
              {addButton(r.card)}
            </li>
          ))}
        </ol>
      </section>

      {/* The viral loop: guests get their own vault, everyone can host the next one. */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-[linear-gradient(135deg,rgba(228,176,98,0.14),rgba(244,114,182,0.12),rgba(192,132,252,0.14))] p-5 text-center">
        {isHost ? (
          <>
            <div className="font-semibold">Again tomorrow?</div>
            <Link
              to="/party"
              className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              Start a new party
            </Link>
          </>
        ) : (
          <>
            <div className="font-semibold">Keep your own watchlist, like your host</div>
            <p className="text-xs text-muted-foreground">
              MovieVault is a fast, simple vault for everything you want to watch. Free, no signup
              needed.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to="/"
                className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                Open MovieVault
              </Link>
              <Link
                to="/party"
                className="inline-flex h-11 items-center rounded-xl border border-white/15 px-5 text-sm"
              >
                Host your own party
              </Link>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

// Vote counts for one title, skipping zeros.
function Counts({ r }: { r: CardResult }) {
  const items = [
    { n: r.love.length, icon: Star, cls: "text-amber-300", fill: true },
    { n: r.yes.length, icon: Heart, cls: "text-emerald-400", fill: true },
    { n: r.maybe.length, icon: Meh, cls: "text-sky-300" },
    { n: r.no.length, icon: X, cls: "text-rose-400/80" },
  ].filter((x) => x.n > 0);
  return (
    <span className="inline-flex items-center gap-2.5 text-xs mono">
      {items.map(({ n, icon: Icon, cls, fill }, i) => (
        <span key={i} className={cn("inline-flex items-center gap-0.5", cls)}>
          <Icon className={cn("h-3 w-3", fill && "fill-current")} /> {n}
        </span>
      ))}
    </span>
  );
}
