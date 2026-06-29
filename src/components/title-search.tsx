import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search, Plus, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchTitlesFn } from "@/lib/titles.functions";
import { posterUrl } from "@/lib/titles";
import { useAddTitleFromHit } from "@/hooks/use-titles-store";

type Hit = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  poster_path: string | null;
};

export function TitleSearch({ onAdded }: { onAdded?: () => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const addMut = useAddTitleFromHit();

  useEffect(() => {
    if (!q.trim()) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await searchTitlesFn({ data: { query: q } });
        setHits(r as Hit[]);
        setOpen(true);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, []);

  function pick(hit: Hit) {
    setAddingId(hit.tmdb_id);
    addMut.mutate(
      { tmdbId: hit.tmdb_id, mediaType: hit.media_type },
      {
        onSuccess: (row: any) => {
          setQ("");
          setOpen(false);
          setAddingId(null);
          onAdded?.();
          if (row?.id) navigate({ to: "/title/$id", params: { id: row.id } });
        },
        onError: (e) => {
          console.error(e);
          setAddingId(null);
        },
      },
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => hits.length && setOpen(true)}
          placeholder="Search movies, shows, actors…"
          className="w-full h-11 pl-10 pr-10 bg-surface border border-border rounded-md text-sm placeholder:text-muted-foreground focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/40"
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin" />
        )}
      </div>
      {open && hits.length > 0 && (
        <div className="absolute z-40 mt-2 w-full bg-surface border border-border rounded-md shadow-2xl overflow-hidden max-h-[420px] overflow-y-auto">
          {hits.map((h) => (
            <button
              key={`${h.media_type}-${h.tmdb_id}`}
              disabled={addingId !== null}
              onClick={() => pick(h)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-surface-hover border-b border-border last:border-0 transition-colors",
                addingId === h.tmdb_id && "opacity-60",
              )}
            >
              {h.poster_path ? (
                <img
                  src={posterUrl(h.poster_path, "w92") || ""}
                  alt=""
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
              {addingId === h.tmdb_id ? (
                <Loader2 className="w-4 h-4 text-primary animate-spin" />
              ) : (
                <Plus className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
