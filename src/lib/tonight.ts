import { streamingOf, type TitleListItem } from "@/lib/titles";
import { servicesFor, SERVICE_IDS, type ServiceId } from "@/lib/services";

// Simple mood -> TMDB genre mapping. No AI needed: genres get you 90% there.
export const MOODS = [
  { id: "any", label: "Surprise me", genres: [] },
  { id: "laugh", label: "Make me laugh", genres: ["Comedy", "Animation"] },
  {
    id: "thrill",
    label: "Edge of my seat",
    genres: ["Thriller", "Action", "Crime", "Action & Adventure"],
  },
  {
    id: "mind",
    label: "Mind-bending",
    genres: ["Science Fiction", "Mystery", "Sci-Fi & Fantasy", "Fantasy"],
  },
  { id: "feels", label: "In my feels", genres: ["Drama", "Romance"] },
  { id: "scary", label: "Scare me", genres: ["Horror"] },
  {
    id: "cozy",
    label: "Cozy night",
    genres: ["Family", "Animation", "Romance", "Music", "Comedy"],
  },
  {
    id: "epic",
    label: "Something epic",
    genres: ["Adventure", "Fantasy", "War", "History", "Western", "War & Politics"],
  },
] as const;
export type MoodId = (typeof MOODS)[number]["id"];

export const TIMES = [
  { id: "short", label: "Under 90 min", max: 90 },
  { id: "two", label: "Up to 2 hours", max: 120 },
  { id: "any", label: "Any length", max: null },
] as const;
export type TimeId = (typeof TIMES)[number]["id"];

export type TonightFilters = { mood: MoodId; time: TimeId; services: ServiceId[] };

// Saved filters from older versions used raw provider names; keep only valid ids.
export function cleanServices(v: unknown): ServiceId[] {
  return Array.isArray(v) ? v.filter((x): x is ServiceId => SERVICE_IDS.includes(x)) : [];
}

export function fitsMood(mood: MoodId, genres: string[] | null | undefined) {
  const g: readonly string[] = MOODS.find((m) => m.id === mood)?.genres ?? [];
  return !g.length || !!genres?.some((x) => g.includes(x));
}

export function matchesFilters(t: TitleListItem, f: TonightFilters) {
  if (!fitsMood(f.mood, t.genres)) return false;
  const max = TIMES.find((x) => x.id === f.time)?.max;
  // Unknown runtime still counts, so missing data doesn't hide titles.
  if (max && t.runtime_minutes && t.runtime_minutes > max) return false;
  if (f.services.length) {
    if (!servicesFor(streamingOf(t)).some((id) => f.services.includes(id))) return false;
  }
  return true;
}

// Everything on your watchlist that fits tonight.
export function tonightPool(titles: TitleListItem[], f: TonightFilters) {
  return titles.filter((t) => !t._pending && t.status === "Watchlist" && matchesFilters(t, f));
}

// Weighted random pick: higher priority and better ratings come up more often,
// but anything in the pool can show up. `seen` avoids repeats on "Another one".
export function pickOne(pool: TitleListItem[], seen: Set<string>) {
  let candidates = pool.filter((t) => !seen.has(t.id));
  if (!candidates.length) candidates = pool; // went through everything: start over
  if (!candidates.length) return null;
  const weight = (t: TitleListItem) => (t.priority ?? 5) ** 2 * (1 + (t.imdb_rating ?? 6) / 10);
  const total = candidates.reduce((s, t) => s + weight(t), 0);
  let r = Math.random() * total;
  for (const t of candidates) {
    r -= weight(t);
    if (r <= 0) return t;
  }
  return candidates[candidates.length - 1];
}

// The whole pool in a weighted-random order (no repeats): a deck to swipe through.
export function weightedOrder(pool: TitleListItem[]) {
  const left = [...pool];
  const out: TitleListItem[] = [];
  while (left.length) {
    const t = pickOne(left, new Set())!;
    out.push(t);
    left.splice(left.indexOf(t), 1);
  }
  return out;
}
