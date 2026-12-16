import { useCallback, useEffect, useRef, useState } from "react";
import { Heart, Info, Meh, Star, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtRuntime, posterUrl } from "@/lib/titles";
import type { PartyCard, Vote } from "@/lib/party";

const SWIPE_X = 110; // px sideways: right = yes, left = nope
const SWIPE_Y = 120; // px up = love, down = maybe
const FLY_MS = 260;

type Drag = { x: number; y: number; dragging: boolean };

// Card stack. Swipe right = yes, left = nope, up = love (limited), down = maybe.
export function SwipeDeck({
  cards,
  onVote,
  lovesLeft,
  onDetails,
}: {
  cards: PartyCard[];
  onVote: (card: PartyCard, v: Vote) => void;
  lovesLeft: number;
  onDetails?: (card: PartyCard) => void;
}) {
  const [drag, setDrag] = useState<Drag>({ x: 0, y: 0, dragging: false });
  const [flying, setFlying] = useState<Vote | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const top = cards[0];

  const commit = useCallback(
    (v: Vote) => {
      if (!top || flying) return;
      if (v === "love" && lovesLeft <= 0) {
        setDrag({ x: 0, y: 0, dragging: false });
        return;
      }
      navigator.vibrate?.(v === "love" ? [15, 40, 15] : 12);
      setFlying(v);
      setDrag((d) => ({
        dragging: false,
        x: v === "yes" ? 700 : v === "no" ? -700 : d.x * 0.3,
        y: v === "love" ? -900 : v === "maybe" ? 900 : d.y + 60,
      }));
      setTimeout(() => {
        onVote(top, v);
        setFlying(null);
        setDrag({ x: 0, y: 0, dragging: false });
      }, FLY_MS);
    },
    [top, flying, onVote, lovesLeft],
  );

  // Arrow keys on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") commit("yes");
      else if (e.key === "ArrowLeft") commit("no");
      else if (e.key === "ArrowUp") commit("love");
      else if (e.key === "ArrowDown") commit("maybe");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit]);

  function onPointerDown(e: React.PointerEvent) {
    if (flying) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
    setDrag({ x: 0, y: 0, dragging: true });
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, dragging: true });
  }
  function onPointerUp() {
    if (!start.current) return;
    start.current = null;
    if (drag.x > SWIPE_X) commit("yes");
    else if (drag.x < -SWIPE_X) commit("no");
    else if (drag.y < -SWIPE_Y && lovesLeft > 0) commit("love");
    else if (drag.y > SWIPE_Y) commit("maybe");
    else setDrag({ x: 0, y: 0, dragging: false }); // snap back
  }

  const yesO = clamp(drag.x / SWIPE_X);
  const noO = clamp(-drag.x / SWIPE_X);
  const side = Math.max(yesO, noO);
  const loveO = lovesLeft > 0 ? clamp(-drag.y / SWIPE_Y) * (1 - side) : 0;
  const maybeO = clamp(drag.y / SWIPE_Y) * (1 - side);

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div className="relative h-[min(56svh,520px)] aspect-[2/3] max-w-full">
        {/* Cards waiting underneath */}
        {cards.slice(1, 3).map((c, i) => (
          <div
            key={c.key}
            className="absolute inset-0 transition-transform duration-300"
            style={{
              transform: `translateY(${(i + 1) * 14}px) scale(${1 - (i + 1) * 0.05})`,
              zIndex: 10 - i,
              opacity: 1 - (i + 1) * 0.25,
            }}
          >
            <CardFace card={c} />
          </div>
        ))}

        {top && (
          <div
            key={top.key}
            role="group"
            aria-label={`${top.title}. Swipe right for yes, left for nope, up to love, down for maybe.`}
            className="absolute inset-0 z-20 cursor-grab active:cursor-grabbing touch-none animate-pop-in"
            style={{
              transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 16}deg)`,
              transition: drag.dragging
                ? "none"
                : `transform ${FLY_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <CardFace card={top} />
            <Stamp
              label="YES"
              className="left-5 top-6 -rotate-12 border-emerald-400 text-emerald-400"
              opacity={yesO}
            />
            <Stamp
              label="NOPE"
              className="right-5 top-6 rotate-12 border-rose-400 text-rose-400"
              opacity={noO}
            />
            <Stamp
              label="LOVE"
              className="left-1/2 bottom-32 -translate-x-1/2 border-amber-300 text-amber-300"
              opacity={loveO}
            />
            <Stamp
              label="MAYBE"
              className="left-1/2 top-16 -translate-x-1/2 border-sky-300 text-sky-300"
              opacity={maybeO}
            />
          </div>
        )}
      </div>

      <div className="flex items-end gap-4">
        <VoteButton
          label="Nope"
          onClick={() => commit("no")}
          className="text-rose-400 hover:border-rose-400/60"
        >
          <X className="h-6 w-6" strokeWidth={2.5} />
        </VoteButton>
        <VoteButton
          label="Maybe"
          small
          onClick={() => commit("maybe")}
          className="text-sky-300 hover:border-sky-300/60"
        >
          <Meh className="h-5 w-5" />
        </VoteButton>
        <VoteButton
          label="Yes"
          onClick={() => commit("yes")}
          className="text-emerald-400 hover:border-emerald-400/60"
        >
          <Heart className="h-6 w-6 fill-current" />
        </VoteButton>
        <VoteButton
          label="Love"
          small
          badge={lovesLeft}
          disabled={lovesLeft <= 0}
          onClick={() => commit("love")}
          className="text-amber-300 hover:border-amber-300/60"
        >
          <Star className="h-5 w-5 fill-current" />
        </VoteButton>
      </div>
      {onDetails && top && (
        <button
          onClick={() => onDetails(top)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <Info className="h-3.5 w-3.5" /> Details
        </button>
      )}
    </div>
  );
}

export function CardFace({ card }: { card: PartyCard }) {
  const meta = [
    card.year,
    card.runtime_minutes ? fmtRuntime(card.runtime_minutes) : null,
    card.media_type === "tv" ? "Series" : "Film",
  ]
    .filter(Boolean)
    .join("  ·  ");
  return (
    <div className="relative h-full w-full overflow-hidden rounded-3xl border border-white/10 bg-surface shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
      {card.poster_path ? (
        <img
          src={posterUrl(card.poster_path, "w500") || ""}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover pointer-events-none"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-2xl font-semibold">
          {card.title}
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 via-45% to-transparent" />
      {card.rating ? (
        <div className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs mono text-white backdrop-blur">
          ★ {card.rating}
        </div>
      ) : null}
      <div className="absolute inset-x-0 bottom-0 space-y-2 p-5 text-white">
        <div className="text-[11px] mono text-white/70">{meta}</div>
        <h3 className="text-2xl font-semibold leading-tight tracking-tight text-balance">
          {card.title}
        </h3>
        {card.genres.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {card.genres.slice(0, 3).map((g) => (
              <span
                key={g}
                className="rounded-full bg-white/12 px-2 py-0.5 text-[11px] text-white/90 backdrop-blur"
              >
                {g}
              </span>
            ))}
          </div>
        )}
        {card.overview && (
          <p className="line-clamp-3 text-xs leading-relaxed text-white/75">{card.overview}</p>
        )}
        <div className="flex items-center gap-2 pt-0.5">
          {card.streaming.map((p) => (
            <img
              key={p.provider}
              src={p.logo}
              alt={p.provider}
              title={p.provider}
              draggable={false}
              className="h-6 w-6 rounded-md pointer-events-none"
            />
          ))}
          {card.added_by && (
            <span className="text-[11px] text-white/70">{card.added_by.name}&apos;s pick</span>
          )}
          {card.recommended_by && (
            <span className="text-[11px] text-white/70">Rec&apos;d by {card.recommended_by}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Stamp({
  label,
  className,
  opacity,
}: {
  label: string;
  className: string;
  opacity: number;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute rounded-lg border-[3px] px-3 py-1 text-3xl font-black tracking-widest bg-black/20 backdrop-blur-[2px]",
        className,
      )}
      style={{ opacity }}
    >
      {label}
    </div>
  );
}

function VoteButton({
  label,
  onClick,
  className,
  small,
  badge,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  small?: boolean;
  badge?: number;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
        className={cn(
          "relative grid place-items-center rounded-full border border-white/12 bg-surface/80 shadow-lg backdrop-blur transition active:scale-90 disabled:opacity-30",
          small ? "h-12 w-12" : "h-16 w-16",
          className,
        )}
      >
        {children}
        {badge !== undefined && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-300 px-1 text-[10px] font-semibold text-black mono">
            {badge}
          </span>
        )}
      </button>
      <span className="text-[10px] text-muted-foreground">{label}</span>
    </div>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
