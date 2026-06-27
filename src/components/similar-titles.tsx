import { useQuery, queryOptions } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TitleCarousel } from "@/components/title-carousel";
import type { Title } from "@/lib/titles";

const titlesQuery = queryOptions({
  queryKey: ["titles"],
  queryFn: async () => {
    const { data, error } = await supabase.from("titles").select("*");
    if (error) throw error;
    return (data ?? []) as Title[];
  },
});

export function SimilarTitles({ current }: { current: Title }) {
  const { data: all = [] } = useQuery(titlesQuery);

  const similar = useMemo(() => {
    const curGenres = new Set(current.genres ?? []);
    const curCast = new Set(current.cast ?? []);
    const scored = all
      .filter((t) => t.id !== current.id && t.status !== "Watched" && t.status !== "Dropped")
      .map((t) => {
        let score = 0;
        const sharedGenres = (t.genres ?? []).filter((g) => curGenres.has(g)).length;
        score += sharedGenres * 3;
        if (current.director && t.director && current.director === t.director) score += 2;
        const sharedCast = Math.min(3, (t.cast ?? []).filter((c) => curCast.has(c)).length);
        score += sharedCast;
        if (t.media_type === current.media_type) score += 1;
        return { t, score };
      })
      .filter((x) => x.score >= 3)
      .sort((a, b) => b.score - a.score || (b.t.imdb_rating ?? 0) - (a.t.imdb_rating ?? 0))
      .slice(0, 12)
      .map((x) => x.t);
    return scored;
  }, [all, current]);

  if (similar.length < 3) return null;

  return (
    <div className="mt-10 pt-6 border-t border-border">
      <TitleCarousel label="You may also like" titles={similar} />
    </div>
  );
}
