import type { Database } from "@/integrations/supabase/types";

export type Title = Database["public"]["Tables"]["titles"]["Row"];

// Columns the list views (library, browse, dashboard, "similar") actually use.
// Heavy fields (synopsis, trailer, backdrop, notes) are only loaded on the
// detail page, so the list query stays small on phones.
export const LIST_COLUMNS =
  "id,user_id,tmdb_id,media_type,title,year,runtime_minutes,poster_path,genres,director,cast,imdb_rating,rotten_tomatoes,metacritic,streaming,recommended_by,priority,status,my_rating,watched_at,created_at,updated_at";

type HeavyColumns = "synopsis" | "trailer_key" | "backdrop_path" | "notes" | "imdb_id";

// A row as shown in lists. `_pending` marks an optimistic row that is still
// being saved (it has a temporary id and can't be opened yet).
export type TitleListItem = Omit<Title, HeavyColumns> & { _pending?: boolean };

export type StreamingProvider = { provider: string; logo: string };

// One TMDB search result (mirrors SearchHit in tmdb.server.ts).
export type SearchHit = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  poster_path: string | null;
};

export function streamingOf(t: { streaming: unknown }): StreamingProvider[] {
  return Array.isArray(t.streaming) ? (t.streaming as StreamingProvider[]) : [];
}

export const STATUSES = ["Watchlist", "Watching", "Watched", "Dropped"] as const;
export type Status = (typeof STATUSES)[number];

// Text colour for each status, shared by the table and the mobile cards.
export function statusClass(status: string) {
  switch (status) {
    case "Watching":
      return "text-primary";
    case "Watched":
      return "text-emerald-400/80";
    case "Dropped":
      return "text-destructive/80";
    default:
      return "text-muted-foreground";
  }
}

export function posterUrl(
  path: string | null,
  size: "w92" | "w185" | "w342" | "w500" | "w780" = "w185",
) {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function backdropUrl(path: string | null) {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/w1280${path}`;
}

export function fmtRuntime(min: number | null) {
  if (!min) return "—";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// A title from TMDB lists (suggestions / trending) that may not be in the library.
// Mirrors DiscoverItem in tmdb.server.ts.
export type DiscoverItem = SearchHit & {
  backdrop_path: string | null;
  overview: string | null;
  vote_average: number | null;
  genres: string[];
};

export const titleKey = (t: { media_type: string; tmdb_id: number }) =>
  `${t.media_type}-${t.tmdb_id}`;
