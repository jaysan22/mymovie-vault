import { Check, Plus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { posterUrl, titleKey, type DiscoverItem } from "@/lib/titles";
import { useSuggestions } from "@/hooks/use-discover";
import { useQuickAdd, useTitlesQuery } from "@/hooks/use-titles-store";
import { usePreview } from "@/components/title-preview";

// "Suggested for you": TMDB recommendations based on your library.
// Tap the poster to look at it; tap + to add it straight away.
export function SuggestedRow() {
  const { items, isPending, usingTrending, error } = useSuggestions();
  const quickAdd = useQuickAdd();
  const preview = usePreview();

  if (error) return null; // suggestions are a bonus; never block the page

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          {usingTrending ? "Trending this week" : "Suggested for you"}
        </h2>
        <span className="text-[11px] text-muted-foreground">
          {usingTrending ? "Add a few to get personal picks" : "Based on what you love"}
        </span>
      </div>
      <div className="-mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 flex gap-2 sm:gap-3 overflow-x-auto pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isPending
          ? Array.from({ length: 8 }, (_, i) => (
              <Skeleton
                key={i}
                className="w-[24vw] max-w-[140px] sm:w-[140px] md:w-[160px] sm:max-w-none aspect-[2/3] shrink-0 rounded-lg"
              />
            ))
          : items
              .slice(0, 16)
              .map((d) => (
                <SuggestionCard
                  key={`${d.media_type}-${d.tmdb_id}`}
                  d={d}
                  onAdd={() => void quickAdd(d)}
                  onOpen={() => preview({ ...d, rating: d.vote_average })}
                />
              ))}
      </div>
    </section>
  );
}

function SuggestionCard({
  d,
  onAdd,
  onOpen,
}: {
  d: DiscoverItem;
  onAdd: () => void;
  onOpen: () => void;
}) {
  // Stays visible after adding (with a tick), so the row doesn't jump around.
  const { data: library = [] } = useTitlesQuery();
  const added = library.some((t) => titleKey(t) === titleKey(d));
  return (
    <div className="group relative w-[24vw] max-w-[140px] sm:w-[140px] md:w-[160px] sm:max-w-none shrink-0 snap-start animate-rise">
      <button onClick={onOpen} aria-label={`Preview ${d.title}`} className="block w-full text-left">
        <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-surface">
          {d.poster_path && (
            <img
              src={posterUrl(d.poster_path, "w185") || ""}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          )}
        </div>
        <div className="mt-1.5 truncate text-xs">{d.title}</div>
        <div className="text-[10px] mono text-muted-foreground">
          {d.year ?? ""}
          {d.media_type === "tv" ? " · Show" : ""}
          {d.vote_average ? ` · ★ ${d.vote_average}` : ""}
        </div>
      </button>
      {added ? (
        <span className="absolute right-1.5 top-[calc(100%-4.5rem)] grid h-8 w-8 place-items-center rounded-full bg-black/70 text-emerald-300 backdrop-blur">
          <Check className="h-4 w-4" />
        </span>
      ) : (
        <button
          onClick={onAdd}
          aria-label={`Add ${d.title} to your vault`}
          className="absolute right-1 top-[calc(100%-4.75rem)] grid h-10 w-10 place-items-center rounded-full active:scale-90 transition"
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur border border-white/15">
            <Plus className="h-4 w-4" />
          </span>
        </button>
      )}
    </div>
  );
}
