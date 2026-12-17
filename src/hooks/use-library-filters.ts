import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { streamingOf, type Status, type TitleListItem } from "@/lib/titles";

export type SortKey =
  | "title"
  | "media_type"
  | "year"
  | "runtime_minutes"
  | "imdb_rating"
  | "rotten_tomatoes"
  | "metacritic"
  | "my_rating"
  | "recommended_by"
  | "priority"
  | "status"
  | "created_at";

// Text columns sort A→Z first; number/date columns sort highest first.
const TEXT_KEYS: SortKey[] = ["title", "media_type", "recommended_by", "status"];

function uniqueSorted(values: Iterable<string>) {
  return Array.from(new Set(values)).sort();
}

// Filters are remembered for this visit (in memory, not storage), so opening a
// title and coming back keeps them. A full reload starts fresh.
const remembered: Record<string, unknown> = {};
function useRemembered<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(key in remembered ? (remembered[key] as T) : initial);
  const set: Dispatch<SetStateAction<T>> = (next) =>
    setValue((prev) => {
      const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      remembered[key] = v;
      return v;
    });
  return [value, set];
}

// Filter + sort state for the library. Shared by the desktop table and the
// mobile card list so both behave the same.
export function useLibraryFilters(titles: TitleListItem[]) {
  const [sortKey, setSortKey] = useRemembered<SortKey>("sortKey", "created_at");
  const [sortDir, setSortDir] = useRemembered<"asc" | "desc">("sortDir", "desc");
  const [type, setType] = useRemembered<"all" | "movie" | "tv">("type", "all");
  const [statusFilter, setStatusFilter] = useRemembered<"all" | Status>("statusFilter", "all");
  const [provider, setProvider] = useRemembered<string | null>("provider", null);
  const [genre, setGenre] = useRemembered<string | null>("genre", null);
  const [recommender, setRecommender] = useRemembered<string | null>("recommender", null);
  const [shortOnly, setShortOnly] = useRemembered("shortOnly", false);

  const providers = useMemo(
    () => uniqueSorted(titles.flatMap((t) => streamingOf(t).map((p) => p.provider))),
    [titles],
  );
  const genres = useMemo(() => uniqueSorted(titles.flatMap((t) => t.genres ?? [])), [titles]);
  const recommenders = useMemo(
    () => uniqueSorted(titles.flatMap((t) => (t.recommended_by ? [t.recommended_by] : []))),
    [titles],
  );

  const filtered = useMemo(
    () =>
      titles.filter((t) => {
        if (type !== "all" && t.media_type !== type) return false;
        if (statusFilter !== "all" && t.status !== statusFilter) return false;
        if (provider && !streamingOf(t).some((p) => p.provider === provider)) return false;
        if (genre && !t.genres?.includes(genre)) return false;
        if (recommender && t.recommended_by !== recommender) return false;
        if (shortOnly && (!t.runtime_minutes || t.runtime_minutes >= 120)) return false;
        return true;
      }),
    [titles, type, statusFilter, provider, genre, recommender, shortOnly],
  );

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // empty values always last
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [filtered, sortKey, sortDir]);

  function toggleSort(k: SortKey) {
    if (k === sortKey) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(k);
      setSortDir(TEXT_KEYS.includes(k) ? "asc" : "desc");
    }
  }

  function setSort(k: SortKey) {
    setSortKey(k);
    setSortDir(TEXT_KEYS.includes(k) ? "asc" : "desc");
  }

  const hasFilter =
    type !== "all" || statusFilter !== "all" || !!provider || !!genre || !!recommender || shortOnly;

  function clearFilters() {
    setType("all");
    setStatusFilter("all");
    setProvider(null);
    setGenre(null);
    setRecommender(null);
    setShortOnly(false);
  }

  return {
    sorted,
    sortKey,
    sortDir,
    toggleSort,
    setSort,
    setSortDir,
    type,
    setType,
    statusFilter,
    setStatusFilter,
    provider,
    setProvider,
    genre,
    setGenre,
    recommender,
    setRecommender,
    shortOnly,
    setShortOnly,
    providers,
    genres,
    recommenders,
    hasFilter,
    clearFilters,
  };
}

export type LibraryFilters = ReturnType<typeof useLibraryFilters>;
