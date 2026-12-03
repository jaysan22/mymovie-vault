import { Plus, Sparkles, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { posterUrl, type DiscoverItem } from "@/lib/titles";
import { useSuggestions } from "@/hooks/use-discover";
import { useQuickAdd } from "@/hooks/use-titles-store";

// "Suggested for you": TMDB recommendations based on your library.
// One tap adds it to the vault (same quick-add + Undo as search).
export function SuggestedRow() {
  const { items, isPending, usingTrending, error } = useSuggestions();
  const quickAdd = useQuickAdd();

  if (error) return null; // suggestions are a bonus; never block the page

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-medium uppercase tracking-wider text-muted-foreground">
          {usingTrending ? (
            <TrendingUp className="w-4 h-4 text-primary" />
          ) : (
            <Sparkles className="w-4 h-4 text-primary" />
          )}
          {usingTrending ? "Trending this week" : "Suggested for you"}
        </h2>
        <span className="text-[11px] text-muted-foreground">
          {usingTrending ? "Add a few to get personal picks" : "Based on what you love"}
        </span>
      </div>
      <div className="-mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 flex gap-3 overflow-x-auto pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isPending
          ? Array.from({ length: 8 }, (_, i) => (
              <Skeleton
                key={i}
                className="w-[112px] sm:w-[128px] aspect-[2/3] shrink-0 rounded-lg"
              />
            ))
          : items
              .slice(0, 16)
              .map((d) => (
                <SuggestionCard
                  key={`${d.media_type}-${d.tmdb_id}`}
                  d={d}
                  onAdd={() => void quickAdd(d)}
                />
              ))}
      </div>
    </section>
  );
}

function SuggestionCard({ d, onAdd }: { d: DiscoverItem; onAdd: () => void }) {
  return (
    <button
      onClick={onAdd}
      title={d.overview ?? d.title}
      aria-label={`Add ${d.title} to your vault`}
      className="group w-[112px] sm:w-[128px] shrink-0 snap-start text-left animate-rise"
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-surface">
        {d.poster_path && (
          <img
            src={posterUrl(d.poster_path, "w185") || ""}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        {d.vote_average ? (
          <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] mono text-white/90 backdrop-blur">
            ★ {d.vote_average}
          </span>
        ) : null}
        <span className="absolute bottom-1.5 right-1.5 grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-active:scale-90">
          <Plus className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-1.5 truncate text-xs">{d.title}</div>
      <div className="text-[10px] mono text-muted-foreground">
        {d.year ?? ""}
        {d.media_type === "tv" ? " · Show" : ""}
      </div>
    </button>
  );
}
