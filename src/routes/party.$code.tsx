import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Copy, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { posterUrl } from "@/lib/titles";
import { EMOJIS, normalizeCode, votedCount, type PartyCard, type PartyState } from "@/lib/party";
import { useParty } from "@/hooks/use-party";
import { SwipeDeck } from "@/components/party/swipe-deck";
import { MatchOverlay } from "@/components/party/match-overlay";
import { PartyResults } from "@/components/party/party-results";
import { Avatar, MemberProgress, PartyBackdrop, gradientText } from "@/components/party/party-ui";

export const Route = createFileRoute("/party/$code")({
  head: ({ params }) => ({
    meta: [
      { title: `Join Party ${normalizeCode(params.code)} — MovieVault` },
      {
        name: "description",
        content: "You're invited to Party Swipe! Swipe on movies together and find the match.",
      },
      { property: "og:title", content: "You're invited to Party Swipe 🎉" },
      {
        property: "og:description",
        content: "Help pick what we watch tonight. Swipe right on what you'd watch.",
      },
    ],
  }),
  component: PartyRoom,
});

function PartyRoom() {
  const code = normalizeCode(Route.useParams().code);
  const p = useParty(code);
  const [celebrate, setCelebrate] = useState<PartyCard | null>(null);
  const [peek, setPeek] = useState(false);
  const celebrated = useRef(new Set<string>());
  const state = p.state;

  // Fire the match overlay when every person in the room has said yes to a card.
  useEffect(() => {
    if (!state || state.phase !== "swiping" || p.members.length < 2) return;
    for (const card of state.deck) {
      if (celebrated.current.has(card.key)) continue;
      if (p.members.every((m) => state.votes[m.id]?.[card.key] === "yes")) {
        celebrated.current.add(card.key);
        setCelebrate(card);
        break;
      }
    }
  }, [state, p.members]);

  const progress = (id: string) => (state ? votedCount(state, id) : 0);

  let body: React.ReactNode;
  if (!p.me || (!state && p.status === "connecting")) {
    body = (
      <Centered>
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Joining party {code}…</p>
      </Centered>
    );
  } else if (!state) {
    body = (
      <Centered>
        <div className="text-5xl">🔍</div>
        <h1 className="text-2xl font-semibold">
          {p.status === "error" ? "Couldn't connect" : "Party not found"}
        </h1>
        <p className="max-w-xs text-sm text-muted-foreground">
          {p.status === "error"
            ? "Check your connection and try again."
            : `Check the code (${code}), or ask the host to keep the party open on their phone.`}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => location.reload()}
            className="h-11 rounded-xl border border-white/15 px-5 text-sm"
          >
            Try again
          </button>
          <Link
            to="/party"
            className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            Host your own
          </Link>
        </div>
      </Centered>
    );
  } else if (!p.me.named || !p.joined) {
    body = (
      <JoinGate
        state={state}
        hostName={p.members.find((m) => m.id === state.hostId)?.name}
        isHost={p.isHost}
        defaultName={p.me.name}
        defaultEmoji={p.me.emoji}
        onJoin={p.join}
      />
    );
  } else if (state.phase === "lobby") {
    body = (
      <Lobby
        code={code}
        state={state}
        members={p.members}
        meId={p.me.id}
        isHost={p.isHost}
        onStart={p.start}
      />
    );
  } else if (state.phase === "results" || peek) {
    body = (
      <>
        {peek && state.phase !== "results" && (
          <button
            onClick={() => setPeek(false)}
            className="mx-auto mb-4 block text-xs text-muted-foreground underline"
          >
            Back to swiping
          </button>
        )}
        <PartyResults state={state} members={p.members} isHost={p.isHost} />
      </>
    );
  } else {
    const mine = state.votes[p.me.id] ?? {};
    const remaining = state.deck.filter((c) => !mine[c.key]);
    const waitingOn = p.members.filter((m) => progress(m.id) < state.deck.length);
    body = (
      <div className="space-y-5">
        <MemberProgress
          members={p.members}
          progress={progress}
          total={state.deck.length}
          meId={p.me.id}
        />
        {remaining.length ? (
          <>
            <SwipeDeck cards={remaining} onVote={(card, v) => p.vote(card.key, v)} />
            <div className="text-center text-xs mono text-muted-foreground">
              {state.deck.length - remaining.length + 1} / {state.deck.length}
            </div>
          </>
        ) : (
          <Centered className="min-h-[50svh]">
            <div className="text-5xl animate-pop-in">🙌</div>
            <h2 className="text-2xl font-semibold">You&apos;re done!</h2>
            <p className="text-sm text-muted-foreground">
              {waitingOn.length
                ? `Waiting for ${waitingOn.map((m) => m.name).join(", ")}…`
                : "Everyone's finished."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {p.isHost ? (
                <button
                  onClick={p.finish}
                  className="h-12 rounded-xl bg-primary px-6 font-semibold text-primary-foreground"
                >
                  Show results to everyone
                </button>
              ) : null}
              <button
                onClick={() => setPeek(true)}
                className="h-12 rounded-xl border border-white/15 px-5 text-sm"
              >
                Peek at results
              </button>
            </div>
          </Centered>
        )}
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-svh">
      <PartyBackdrop />
      <header className="mx-auto flex max-w-xl items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
        <Link to="/" className="flex items-center gap-2">
          <div className="grid h-6 w-6 place-items-center rounded-sm bg-primary">
            <span className="text-[10px] font-bold tracking-tighter text-primary-foreground">
              MV
            </span>
          </div>
          <span className="text-sm font-semibold tracking-tight">Party Swipe</span>
        </Link>
        <div className="flex items-center gap-2">
          {p.isHost && state?.phase === "swiping" && (
            <button
              onClick={p.finish}
              className="h-8 rounded-full border border-white/15 px-3 text-xs text-muted-foreground hover:text-foreground"
            >
              End
            </button>
          )}
          <span className="rounded-full border border-white/10 bg-surface/70 px-3 py-1 text-xs mono tracking-[0.2em] backdrop-blur">
            {code}
          </span>
        </div>
      </header>
      {!p.isHost && state && !p.hostOnline && state.phase !== "results" && p.joined && (
        <div className="mx-auto max-w-xl px-4">
          <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-center text-xs text-amber-200">
            The host&apos;s phone went quiet. You can keep swiping; votes sync when they&apos;re
            back.
          </div>
        </div>
      )}
      <main className="mx-auto max-w-xl px-4 py-4 pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        {body}
      </main>

      {celebrate && (
        <MatchOverlay
          card={celebrate}
          members={p.members}
          onKeepSwiping={() => setCelebrate(null)}
          onSeeResults={() => {
            setCelebrate(null);
            if (p.isHost) p.finish();
            else setPeek(true);
          }}
        />
      )}
    </div>
  );
}

function JoinGate({
  state,
  hostName,
  isHost,
  defaultName,
  defaultEmoji,
  onJoin,
}: {
  state: PartyState;
  hostName?: string;
  isHost: boolean;
  defaultName: string;
  defaultEmoji: string;
  onJoin: (name: string, emoji: string) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [emoji, setEmoji] = useState(defaultEmoji);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onJoin(name, emoji);
      }}
      className="mx-auto max-w-sm space-y-6 py-4 text-center animate-rise"
    >
      <PosterFan cards={state.deck} />
      <div>
        <h1 className={`text-3xl font-black italic tracking-tight ${gradientText}`}>
          {isHost ? "Your party's ready" : "You're invited!"}
        </h1>
        <p className="mt-2 text-sm text-foreground/75">
          {isHost
            ? "Pick a name and an avatar so friends know it's you."
            : `${hostName ?? "A friend"} wants help picking what to watch. ${state.deck.length} titles, one match.`}
        </p>
      </div>
      <div className="space-y-3 rounded-3xl border border-white/10 bg-surface/70 p-5 text-left backdrop-blur-xl">
        <label
          className="block text-[11px] uppercase tracking-[0.16em] text-muted-foreground"
          htmlFor="party-name"
        >
          Your name
        </label>
        <input
          id="party-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          placeholder="e.g. Sam"
          autoComplete="nickname"
          className="h-12 w-full rounded-xl border border-border bg-background/60 px-4 text-base focus:border-primary/60 focus:outline-none"
        />
        <div className="grid grid-cols-8 gap-1.5">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmoji(e)}
              aria-pressed={emoji === e}
              aria-label={`Avatar ${e}`}
              className={cn(
                "grid aspect-square place-items-center rounded-lg text-xl transition active:scale-90",
                emoji === e
                  ? "bg-primary/20 ring-2 ring-primary"
                  : "bg-background/40 hover:bg-surface-hover",
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <button
        type="submit"
        disabled={!name.trim()}
        className="h-14 w-full rounded-2xl bg-gradient-to-r from-amber-400 via-rose-400 to-fuchsia-500 text-base font-semibold text-black shadow-[0_15px_40px_-12px_rgba(244,114,182,0.7)] transition active:scale-[0.98] disabled:opacity-50"
      >
        {isHost ? "Open the lobby" : "Join the party"} {emoji}
      </button>
    </form>
  );
}

function Lobby({
  code,
  state,
  members,
  meId,
  isHost,
  onStart,
}: {
  code: string;
  state: PartyState;
  members: { id: string; name: string; emoji: string }[];
  meId: string;
  isHost: boolean;
  onStart: () => void;
}) {
  const host = members.find((m) => m.id === state.hostId);
  const url = typeof window !== "undefined" ? `${window.location.origin}/party/${code}` : "";

  async function share() {
    const data = {
      title: "Party Swipe 🎉",
      text: `Help pick what we watch tonight! Code: ${code}`,
      url,
    };
    try {
      if (navigator.share) await navigator.share(data);
      else await copy();
    } catch {
      /* user closed the share sheet */
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied");
    } catch {
      toast(`Share this code: ${code}`);
    }
  }

  return (
    <div className="space-y-7 py-2 text-center animate-rise">
      <section>
        <div className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">
          Party code
        </div>
        <div className="mt-3 flex justify-center gap-2">
          {code.split("").map((ch, i) => (
            <span
              key={i}
              className="grid h-14 w-11 place-items-center rounded-xl border border-white/15 bg-surface/80 text-3xl font-bold mono shadow-lg backdrop-blur animate-pop-in"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className={gradientText}>{ch}</span>
            </span>
          ))}
        </div>
        <div className="mt-4 flex justify-center gap-2">
          <button
            onClick={share}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground active:scale-[0.98]"
          >
            <Share2 className="h-4 w-4" /> Invite friends
          </button>
          <button
            onClick={copy}
            aria-label="Copy invite link"
            className="grid h-11 w-11 place-items-center rounded-xl border border-white/15 bg-surface/70"
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-white/10 bg-surface/60 p-5 backdrop-blur-xl">
        <div className="mb-4 text-sm text-muted-foreground">
          {members.length <= 1
            ? "Waiting for friends to join…"
            : `${members.length} people in the room`}
        </div>
        <div className="flex flex-wrap justify-center gap-4">
          {members.map((m) => (
            <div key={m.id} className="flex w-16 flex-col items-center gap-1.5 animate-pop-in">
              <Avatar member={m} size="lg" ring={m.id === state.hostId} />
              <span className={cn("max-w-full truncate text-xs", m.id === meId && "text-primary")}>
                {m.id === meId ? "You" : m.name}
              </span>
            </div>
          ))}
          {members.length <= 1 && (
            <div className="flex w-16 flex-col items-center gap-1.5">
              <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-white/15 text-2xl text-white/30 animate-pulse">
                ?
              </div>
              <span className="text-xs text-muted-foreground">…</span>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <PosterFan cards={state.deck} small />
        <div className="text-xs text-muted-foreground">
          {state.deck.length} titles · {state.deckLabel}
        </div>
        <div className="flex justify-center gap-4 text-xs text-muted-foreground">
          <span>
            <span className="text-rose-400">✕</span> nope
          </span>
          <span>
            <span className="text-sky-300">↷</span> pass
          </span>
          <span>
            <span className="text-emerald-400">♥</span> yes
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          When everyone says yes, it&apos;s a match ✨
        </p>
      </section>

      {isHost ? (
        <button
          onClick={onStart}
          className="h-14 w-full rounded-2xl bg-gradient-to-r from-amber-400 via-rose-400 to-fuchsia-500 text-base font-semibold text-black shadow-[0_15px_40px_-12px_rgba(244,114,182,0.7)] transition active:scale-[0.98]"
        >
          {members.length <= 1 ? "Start anyway" : `Start swiping (${members.length})`}
        </button>
      ) : (
        <div className="text-sm text-muted-foreground">
          Waiting for {host?.name ?? "the host"} to start
          <span className="inline-flex w-6 justify-start">
            <span className="animate-pulse">…</span>
          </span>
        </div>
      )}
    </div>
  );
}

function PosterFan({ cards, small }: { cards: PartyCard[]; small?: boolean }) {
  const three = useMemo(() => cards.filter((c) => c.poster_path).slice(0, 3), [cards]);
  const w = small ? "w-16" : "w-24";
  return (
    <div className={cn("relative mx-auto flex justify-center", small ? "h-24" : "h-36")}>
      {three.map((c, i) => (
        <img
          key={c.key}
          src={posterUrl(c.poster_path, "w185") || ""}
          alt=""
          className={cn(
            "absolute aspect-[2/3] rounded-lg border border-white/15 object-cover shadow-xl animate-pop-in",
            w,
          )}
          style={{
            transform: `translateX(${(i - 1) * (small ? 36 : 54)}px) rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? -6 : 4}px)`,
            zIndex: i === 1 ? 3 : 1,
            animationDelay: `${i * 80}ms`,
          }}
        />
      ))}
    </div>
  );
}

function Centered({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex min-h-[70svh] flex-col items-center justify-center gap-4 text-center",
        className,
      )}
    >
      {children}
    </div>
  );
}
