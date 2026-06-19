import type { Database } from "@/integrations/supabase/types";

export type Title = Database["public"]["Tables"]["titles"]["Row"];

export const STATUSES = ["Watchlist", "Watching", "Watched", "Dropped"] as const;
export type Status = (typeof STATUSES)[number];

export function posterUrl(path: string | null, size: "w92" | "w185" | "w342" | "w500" = "w185") {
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
