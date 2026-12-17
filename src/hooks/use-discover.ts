import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { suggestFn, trendingFn } from "@/lib/titles.functions";
import { titleKey, type DiscoverItem, type TitleListItem } from "@/lib/titles";
import { useTitlesQuery } from "@/hooks/use-titles-store";
import { useTaste } from "@/lib/taste";

const HOUR = 60 * 60_000;

// Pick up to 5 "seed" titles that say the most about your taste: things you
// rated highly, then things you're most excited about. The choice rotates daily
// so suggestions stay fresh but don't change on every visit.
function pickSeeds(titles: TitleListItem[]) {
  const scored = titles
    .filter((t) => !t._pending)
    .map((t) => ({
      t,
      score: (t.my_rating ?? 0) * 3 + (t.priority ?? 5) + (t.imdb_rating ?? 0) / 2,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.t);
  const day = Math.floor(Date.now() / (24 * HOUR));
  const rotated = scored.map((_, i) => scored[(i + day) % scored.length]);
  return rotated
    .slice(0, 5)
    .map((t) => ({ tmdbId: t.tmdb_id, mediaType: t.media_type as "movie" | "tv" }));
}

export function useTrending() {
  return useQuery({
    queryKey: ["trending"],
    queryFn: () => trendingFn() as Promise<DiscoverItem[]>,
    staleTime: HOUR,
  });
}

// Suggestions based on your library, minus what's already in it.
// Falls back to trending when the library is empty.
export function useSuggestions() {
  const { data: library = [], isPending: libPending } = useTitlesQuery();
  const taste = useTaste();
  // Up to 2 titles you said "More like this" to, then the best of your library (6 max).
  const seeds = useMemo(() => {
    const liked = taste.liked
      .slice(0, 2)
      .map((t) => ({ tmdbId: t.tmdb_id, mediaType: t.media_type }));
    const fromLibrary = pickSeeds(library).filter(
      (s) => !liked.some((l) => l.tmdbId === s.tmdbId && l.mediaType === s.mediaType),
    );
    return [...liked, ...fromLibrary].slice(0, liked.length ? 6 : 5);
  }, [library, taste.liked]);
  const seedKey = seeds.map((s) => `${s.mediaType}-${s.tmdbId}`).join(",");

  const suggest = useQuery({
    queryKey: ["suggest", seedKey],
    queryFn: () => suggestFn({ data: { seeds } }) as Promise<DiscoverItem[]>,
    enabled: !libPending && seeds.length > 0,
    staleTime: HOUR,
  });
  const trending = useTrending();
  const usingTrending = !libPending && seeds.length === 0;

  // Hide what's already in your library and anything you said "Less like this" to.
  const inLibrary = useMemo(
    () => new Set([...library.map(titleKey), ...taste.disliked.map((t) => t.key)]),
    [library, taste.disliked],
  );
  const source = usingTrending ? trending : suggest;
  const items = useMemo(
    () => (source.data ?? []).filter((d) => !inLibrary.has(titleKey(d))),
    [source.data, inLibrary],
  );

  return { items, isPending: libPending || source.isPending, usingTrending, error: source.error };
}
