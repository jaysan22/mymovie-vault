import { useCallback, useEffect, useRef, useState } from "react";
import { Heart, Redo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtRuntime, posterUrl } from "@/lib/titles";
import type { PartyCard, Vote } from "@/lib/party";

const SWIPE_X = 110; // px sideways to count as yes/no
const SWIPE_Y = 120; // px up to count as pass
const FLY_MS = 260;

type Drag = { x: number; y: number; dragging: boolean };

// Tinder-style card stack. Swipe right = yes, left = nope, up = pass.
export function SwipeDeck({
  cards,
  onVote,
  onTap,
}: {
  cards: PartyCard[];
  onVote: (card: PartyCard, v: Vote) => void;
  onTap?: (card: PartyCard) => void; // a tap (not a drag) on the top card
}) {
  const [drag, setDrag] = useState<Drag>({ x: 0, y: 0, dragging: false });
  const [flying, setFlying] = useState<Vote | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const top = cards[0];

  const commit = useCallback(
    (v: Vote) => {
      if (!top || flying) return;
      navigator.vibrate?.(12);
      setFlying(v);
      setDrag((d) => ({
        dragging: false,
        x: v === "yes" ? 700 : v === "no" ? -700 : d.x * 0.3,
        y: v === "pass" ? -900 : d.y + 60,
      }));
      setTimeout(() => {
        onVote(top, v);
        setFlying(null);
        setDrag({ x: 0, y: 0, dragging: false });
      }, FLY_MS);
    },
    [top, flying, onVote],
  );

  // Arrow keys on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") commit("yes");
      else if (e.key === "ArrowLeft") commit("no");
      else if (e.key === "ArrowUp") commit("pass");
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
    if (Math.abs(drag.x) < 6 && Math.abs(drag.y) < 6 && top && onTap) {
      setDrag({ x: 0, y: 0, dragging: false });
      onTap(top);
      return;
    }
    if (drag.x > SWIPE_X) commit("yes");
    else if (drag.x < -SWIPE_X) commit("no");
    else if (drag.y < -SWIPE_Y) commit("pass");
    else setDrag({ x: 0, y: 0, dragging: false }); // snap back
  }

  const yesO = clamp(drag.x / SWIPE_X);
  const noO = clamp(-drag.x / SWIPE_X);
  const passO = clamp(-drag.y / SWIPE_Y) * (1 - Math.max(yesO, noO));

  return (
    <div className="flex flex-col items-center gap-5 select-none">
      <div className="relative h-[min(62svh,540px)] aspect-[2/3]">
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
            aria-label={`${top.title}. Swipe right for yes, left for no, up to pass.`}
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
              label="PASS"
              className="left-1/2 bottom-28 -translate-x-1/2 border-sky-300 text-sky-300"
              opacity={passO}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-5">
        <RoundButton
          label="Nope"
          onClick={() => commit("no")}
          className="h-16 w-16 text-rose-400 hover:bg-rose-500/10 hover:border-rose-400/60"
        >
          <X className="h-7 w-7" strokeWidth={2.5} />
        </RoundButton>
        <RoundButton
          label="Pass"
          onClick={() => commit("pass")}
          className="h-12 w-12 text-sky-300 hover:bg-sky-400/10 hover:border-sky-300/60"
        >
          <Redo2 className="h-5 w-5" />
        </RoundButton>
        <RoundButton
          label="Yes"
          onClick={() => commit("yes")}
          className="h-16 w-16 text-emerald-400 hover:bg-emerald-500/10 hover:border-emerald-400/60"
        >
          <Heart className="h-7 w-7 fill-current" />
        </RoundButton>
      </div>
      <p className="hidden md:block text-[11px] text-muted-foreground">Tip: use ← ↑ → keys</p>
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

function RoundButton({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid place-items-center rounded-full border border-white/12 bg-surface/80 shadow-lg backdrop-blur transition active:scale-90",
        className,
      )}
    >
      {children}
    </button>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
