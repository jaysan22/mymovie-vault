// "More like this" / "Less like this" from Tonight, remembered on this device.
//
// How it's used:
// - Liked titles become seeds for "Suggested for you" (see use-discover).
// - Disliked titles never come back in suggestions or Tonight.
// - Genres you liked/disliked nudge the order of the Tonight deck.
import { useSyncExternalStore } from "react";

export type TasteItem = {
  key: string; // "movie-123"
  tmdb_id: number;
  media_type: "movie" | "tv";
  genres: string[];
};
export type Taste = { liked: TasteItem[]; disliked: TasteItem[] };

const KEY = "mv:taste:v1";
const MAX = 40; // keep the most recent ones
const EMPTY: Taste = { liked: [], disliked: [] };

let cache: Taste | null = null;
const listeners = new Set<() => void>();

function read(): Taste {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    cache = raw?.liked ? raw : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache!;
}

function write(next: Taste) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: works until the tab closes */
  }
  listeners.forEach((l) => l());
}

const pick = (c: TasteItem): TasteItem => ({
  key: c.key,
  tmdb_id: c.tmdb_id,
  media_type: c.media_type,
  genres: c.genres ?? [],
});

// Liking removes a dislike and vice versa. Calling it again on the same title undoes it.
export function setTaste(c: TasteItem, verdict: "like" | "dislike" | null) {
  const t = read();
  const liked = t.liked.filter((x) => x.key !== c.key);
  const disliked = t.disliked.filter((x) => x.key !== c.key);
  if (verdict === "like") liked.unshift(pick(c));
  if (verdict === "dislike") disliked.unshift(pick(c));
  write({ liked: liked.slice(0, MAX), disliked: disliked.slice(0, MAX) });
}

export function verdictOf(t: Taste, key: string): "like" | "dislike" | null {
  if (t.liked.some((x) => x.key === key)) return "like";
  if (t.disliked.some((x) => x.key === key)) return "dislike";
  return null;
}

export function useTaste(): Taste {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
}

// How much a title fits your taste: + for genres you liked, - for genres you
// disliked. Small numbers on purpose, so it nudges the order rather than taking over.
export function tasteScore(genres: string[], t: Taste) {
  if (!genres.length || (!t.liked.length && !t.disliked.length)) return 0;
  const count = (items: TasteItem[], g: string) => items.filter((x) => x.genres.includes(g)).length;
  return genres.reduce(
    (sum, g) => sum + Math.min(count(t.liked, g), 3) - Math.min(count(t.disliked, g), 3),
    0,
  );
}
