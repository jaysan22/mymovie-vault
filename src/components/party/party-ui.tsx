import { cn } from "@/lib/utils";
import { initials, memberColor, type Member } from "@/lib/party";

// Slowly drifting coloured glows behind party screens.
export function PartyBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background"
    >
      <div className="absolute -left-1/4 -top-1/4 h-[70vh] w-[70vh] rounded-full bg-amber-400/20 blur-[110px] animate-glow" />
      <div className="absolute -right-1/4 top-1/4 h-[70vh] w-[70vh] rounded-full bg-fuchsia-500/20 blur-[120px] animate-glow [animation-delay:-3s]" />
      <div className="absolute bottom-[-30%] left-1/4 h-[60vh] w-[60vh] rounded-full bg-violet-500/15 blur-[120px] animate-glow [animation-delay:-5s]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,var(--color-background)_85%)]" />
    </div>
  );
}

export const gradientText =
  "bg-gradient-to-r from-amber-300 via-rose-300 to-fuchsia-400 bg-clip-text text-transparent";

export function Avatar({
  member,
  size = "md",
  ring,
  className,
}: {
  member: Member;
  size?: "sm" | "md" | "lg";
  ring?: boolean;
  className?: string;
}) {
  const color = memberColor(member.id);
  return (
    <div
      title={member.name}
      style={{ backgroundColor: `${color}26`, color, borderColor: `${color}55` }}
      className={cn(
        "grid shrink-0 place-items-center rounded-full border font-semibold tracking-tight",
        size === "sm" && "h-6 w-6 text-[9px]",
        size === "md" && "h-10 w-10 text-sm",
        size === "lg" && "h-16 w-16 text-xl",
        ring && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        className,
      )}
    >
      {initials(member.name)}
    </div>
  );
}

// Row of avatars with a progress ring showing how far each person has swiped.
export function MemberProgress({
  members,
  progress,
  total,
  meId,
}: {
  members: Member[];
  progress: (id: string) => number;
  total: number;
  meId?: string;
}) {
  return (
    <div className="flex items-center justify-center gap-2.5">
      {members.map((m) => {
        const done = progress(m.id);
        const pct = total ? done / total : 0;
        return (
          <div
            key={m.id}
            className="flex flex-col items-center gap-1 animate-pop-in"
            title={`${m.name}: ${done}/${total}`}
          >
            <div className="relative">
              <svg
                viewBox="0 0 44 44"
                className="absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)] -rotate-90"
              >
                <circle
                  cx="22"
                  cy="22"
                  r="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  className="text-white/10"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={`${pct * 125.6} 125.6`}
                  className={cn(
                    "transition-[stroke-dasharray] duration-500",
                    pct >= 1 ? "text-emerald-400" : "text-primary",
                  )}
                />
              </svg>
              <Avatar member={m} />
            </div>
            <span
              className={cn(
                "max-w-[64px] truncate text-[10px]",
                m.id === meId ? "text-primary" : "text-muted-foreground",
              )}
            >
              {m.id === meId ? "You" : m.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
