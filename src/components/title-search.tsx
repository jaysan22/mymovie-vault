import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, Plus, Loader2, Check, X } from "lucide-react";
import { searchTitlesFn } from "@/lib/titles.functions";
import { posterUrl, type SearchHit } from "@/lib/titles";
import { cn } from "@/lib/utils";
import { useQuickAdd, useTitlesQuery } from "@/hooks/use-titles-store";
import { usePreview } from "@/components/title-preview";

// Used by the bottom nav to focus the search box.
export const SEARCH_INPUT_ID = "title-search-input";

const hitKey = (h: { media_type: string; tmdb_id: number }) => `${h.media_type}-${h.tmdb_id}`;

export function TitleSearch() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const quickAdd = useQuickAdd();
  const preview = usePreview();
  const { data: library = [] } = useTitlesQuery();

  // Wait until typing pauses before searching.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  // Results are cached per query, so retyping a search is instant.
  const search = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => searchTitlesFn({ data: { query: debounced } }) as Promise<SearchHit[]>,
    enabled: debounced.length > 0,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const hits = q.trim() ? (search.data ?? []) : [];
  // While typing, the previous query's results stay visible (no flicker) but
  // are dimmed and can't be tapped, so you never add the wrong title by accident.
  const stale = search.isPlaceholderData || debounced !== q.trim();

  // Which results are already in the library (key -> row id).
  const inLibrary = useMemo(() => {
    const m = new Map<string, string>();
    library.forEach((t) => m.set(hitKey(t), t.id));
    return m;
  }, [library]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, []);

  // Tap a result: look at it first (or open it, if it's already in the library).
  function openHit(hit: SearchHit) {
    if (stale) return;
    const existingId = inLibrary.get(hitKey(hit));
    if (existingId) {
      if (existingId.startsWith("pending:")) return; // still saving
      setOpen(false);
      navigate({ to: "/title/$id", params: { id: existingId } });
      return;
    }
    preview(hit);
  }

  // Tap the + : add straight away and stay here, ready for the next search.
  function add(hit: SearchHit) {
    if (stale || inLibrary.has(hitKey(hit))) return;
    void quickAdd(hit);
    setQ("");
    setOpen(false);
    inputRef.current?.focus();
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          id={SEARCH_INPUT_ID}
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder="Search movies & shows to add…"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          className="w-full h-12 md:h-11 pl-10 pr-10 bg-surface border border-border rounded-md text-base md:text-sm placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/40 [&::-webkit-search-cancel-button]:hidden"
        />
        {search.isFetching ? (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin" />
        ) : q ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>
      {open && hits.length > 0 && (
        <div
          aria-busy={stale}
          className={cn(
            "absolute z-40 mt-2 w-full bg-surface border border-border rounded-md shadow-2xl overflow-hidden max-h-[60vh] md:max-h-[420px] overflow-y-auto transition-opacity",
            stale && "opacity-50 pointer-events-none",
          )}
        >
          {hits.map((h) => {
            const added = inLibrary.has(hitKey(h));
            return (
              <div
                key={hitKey(h)}
                className="flex items-center border-b border-border last:border-0 hover:bg-surface-hover transition-colors"
              >
                <button
                  onClick={() => openHit(h)}
                  aria-label={added ? `Open ${h.title}` : `Preview ${h.title}`}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 min-h-[64px] text-left active:bg-surface-hover"
                >
                  {h.poster_path ? (
                    <img
                      src={posterUrl(h.poster_path, "w92") || ""}
                      alt=""
                      width={36}
                      height={54}
                      loading="lazy"
                      decoding="async"
                      className="w-9 h-[54px] object-cover rounded-sm bg-background"
                    />
                  ) : (
                    <div className="w-9 h-[54px] rounded-sm bg-background" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{h.title}</div>
                    <div className="text-xs text-muted-foreground mono">
                      {h.media_type === "tv" ? "Show" : "Movie"}
                      {h.year ? ` · ${h.year}` : ""}
                    </div>
                  </div>
                </button>
                {added ? (
                  <span className="inline-flex items-center gap-1 pr-4 text-xs text-emerald-400/80 shrink-0">
                    <Check className="w-4 h-4" /> In library
                  </span>
                ) : (
                  <button
                    onClick={() => add(h)}
                    aria-label={`Add ${h.title}`}
                    className="mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary active:scale-90 transition"
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/15">
                      <Plus className="w-4 h-4" />
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
