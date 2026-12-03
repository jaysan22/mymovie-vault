import { useEffect } from "react";
import { Confetti } from "@/components/confetti";
import { posterUrl } from "@/lib/titles";
import type { Member, PartyCard } from "@/lib/party";
import { Avatar, gradientText } from "@/components/party/party-ui";

// Full-screen celebration when everyone swiped yes on the same title.
export function MatchOverlay({
  card,
  members,
  onKeepSwiping,
  onSeeResults,
}: {
  card: PartyCard;
  members: Member[];
  onKeepSwiping: () => void;
  onSeeResults: () => void;
}) {
  useEffect(() => {
    navigator.vibrate?.([30, 60, 30]);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`It's a match: ${card.title}`}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black/80 px-6 backdrop-blur-xl animate-rise"
    >
      <Confetti />
      <div
        className={`text-5xl md:text-6xl font-black italic tracking-tight animate-pop-in ${gradientText}`}
      >
        It&apos;s a match!
      </div>
      <div className="relative animate-pop-in [animation-delay:120ms]">
        <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-amber-400/40 via-rose-400/40 to-fuchsia-500/40 blur-2xl" />
        {card.poster_path && (
          <img
            src={posterUrl(card.poster_path, "w342") || ""}
            alt=""
            className="relative h-[38svh] max-h-[360px] aspect-[2/3] rotate-[-3deg] rounded-2xl border border-white/20 object-cover shadow-2xl"
          />
        )}
      </div>
      <div className="text-center animate-rise [animation-delay:200ms]">
        <div className="text-xl font-semibold">{card.title}</div>
        <div className="mt-1 text-sm text-white/70">Everyone said yes 💛</div>
        <div className="mt-3 flex justify-center -space-x-2">
          {members.map((m) => (
            <Avatar key={m.id} member={m} className="border-2 border-black" />
          ))}
        </div>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-2 animate-rise [animation-delay:280ms]">
        <button
          onClick={onSeeResults}
          className="h-12 rounded-xl bg-primary font-semibold text-primary-foreground shadow-[0_10px_40px_-10px_var(--color-primary)] active:scale-[0.98]"
        >
          Let&apos;s watch this 🍿
        </button>
        <button
          onClick={onKeepSwiping}
          className="h-12 rounded-xl border border-white/15 text-sm text-white/85 active:scale-[0.98]"
        >
          Keep swiping
        </button>
      </div>
    </div>
  );
}
