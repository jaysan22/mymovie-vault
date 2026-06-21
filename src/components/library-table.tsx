import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpDown, ArrowUp, ArrowDown, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { posterUrl, fmtRuntime, STATUSES, type Status, type Title } from "@/lib/titles";
import { StarRating } from "@/components/star-rating";

type SortKey =
  | "title" | "media_type" | "year" | "runtime_minutes"
  | "imdb_rating" | "rotten_tomatoes" | "metacritic" | "my_rating"
  | "recommended_by" | "priority" | "status" | "created_at";

export function LibraryTable({ titles }: { titles: Title[] }) {
  const qc = useQueryClient();
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [type, setType] = useState<"all" | "movie" | "tv">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | Status>("all");
  const [provider, setProvider] = useState<string | null>(null);
  const [genre, setGenre] = useState<string | null>(null);
  const [recommender, setRecommender] = useState<string | null>(null);
  const [shortOnly, setShortOnly] = useState(false);

  const providers = useMemo(() => {
    const s = new Set<string>();
    titles.forEach((t) => (t.streaming as any[])?.forEach((p) => s.add(p.provider)));
    return Array.from(s).sort();
  }, [titles]);
  const genres = useMemo(() => {
    const s = new Set<string>();
    titles.forEach((t) => t.genres?.forEach((g) => s.add(g)));
    return Array.from(s).sort();
  }, [titles]);
  const recommenders = useMemo(() => {
    const s = new Set<string>();
    titles.forEach((t) => t.recommended_by && s.add(t.recommended_by));
    return Array.from(s).sort();
  }, [titles]);

  const filtered = useMemo(() => {
    return titles.filter((t) => {
      if (type !== "all" && t.media_type !== type) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (provider && !(t.streaming as any[])?.some((p) => p.provider === provider)) return false;
      if (genre && !t.genres?.includes(genre)) return false;
      if (recommender && t.recommended_by !== recommender) return false;
      if (shortOnly && (!t.runtime_minutes || t.runtime_minutes >= 120)) return false;
      return true;
    });
  }, [titles, type, statusFilter, provider, genre, recommender, shortOnly]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a: any, b: any) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number")
        return sortDir === "asc" ? av - bv : bv - av;
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
    return arr;
  }, [filtered, sortKey, sortDir]);

  function toggleSort(k: SortKey) {
    if (k === sortKey) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(k);
      setSortDir(k === "title" || k === "media_type" || k === "recommended_by" || k === "status" ? "asc" : "desc");
    }
  }

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Title> }) => {
      const { error } = await supabase.from("titles").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["titles"] }),
  });

  const hasFilter =
    type !== "all" || statusFilter !== "all" || provider || genre || recommender || shortOnly;

  return (
    <div className="space-y-3">
      {/* filter chips */}
      <div className="flex flex-wrap gap-1.5 items-center">
        <Chip active={type === "all"} onClick={() => setType("all")}>All</Chip>
        <Chip active={type === "movie"} onClick={() => setType("movie")}>Movies</Chip>
        <Chip active={type === "tv"} onClick={() => setType("tv")}>Shows</Chip>
        <Divider />
        {STATUSES.map((s) => (
          <Chip key={s} active={statusFilter === s} onClick={() => setStatusFilter(statusFilter === s ? "all" : s)}>{s}</Chip>
        ))}
        <Divider />
        <Chip active={shortOnly} onClick={() => setShortOnly(!shortOnly)}>Under 2h</Chip>
        {providers.length > 0 && (
          <Select label="Streaming" value={provider} onChange={setProvider} options={providers} />
        )}
        {genres.length > 0 && (
          <Select label="Genre" value={genre} onChange={setGenre} options={genres} />
        )}
        {recommenders.length > 0 && (
          <Select label="Recommended by" value={recommender} onChange={setRecommender} options={recommenders} />
        )}
        {hasFilter && (
          <button
            onClick={() => { setType("all"); setStatusFilter("all"); setProvider(null); setGenre(null); setRecommender(null); setShortOnly(false); }}
            className="text-xs text-muted-foreground hover:text-foreground ml-1 inline-flex items-center gap-1"
          >
            <X className="w-3 h-3" /> Clear
          </button>
        )}
        <div className="ml-auto text-xs text-muted-foreground mono">{sorted.length} {sorted.length === 1 ? "title" : "titles"}</div>
      </div>

      <div className="border border-border rounded-md overflow-hidden bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground bg-background/40">
                <Th className="w-[44px] min-w-[44px]">&nbsp;</Th>
                <Th sortable onClick={() => toggleSort("title")} active={sortKey === "title"} dir={sortDir}>Title</Th>
                <Th sortable onClick={() => toggleSort("media_type")} active={sortKey === "media_type"} dir={sortDir}>Type</Th>
                <Th>Genre</Th>
                <Th sortable onClick={() => toggleSort("year")} active={sortKey === "year"} dir={sortDir} className="text-right">Year</Th>
                <Th sortable onClick={() => toggleSort("runtime_minutes")} active={sortKey === "runtime_minutes"} dir={sortDir} className="text-right">Runtime</Th>
                <Th sortable onClick={() => toggleSort("imdb_rating")} active={sortKey === "imdb_rating"} dir={sortDir} className="text-right">IMDb</Th>
                <Th sortable onClick={() => toggleSort("rotten_tomatoes")} active={sortKey === "rotten_tomatoes"} dir={sortDir} className="text-right">RT</Th>
                <Th sortable onClick={() => toggleSort("metacritic")} active={sortKey === "metacritic"} dir={sortDir} className="text-right">MC</Th>
                <Th sortable onClick={() => toggleSort("my_rating")} active={sortKey === "my_rating"} dir={sortDir}>My Rating</Th>
                <Th>Streaming</Th>
                <Th sortable onClick={() => toggleSort("recommended_by")} active={sortKey === "recommended_by"} dir={sortDir}>Rec by</Th>
                <Th sortable onClick={() => toggleSort("priority")} active={sortKey === "priority"} dir={sortDir} className="text-right">Priority</Th>
                <Th sortable onClick={() => toggleSort("status")} active={sortKey === "status"} dir={sortDir}>Status</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t) => (
                <tr key={t.id} className="border-t border-border hover:bg-surface-hover group">
                  <Td className="py-1.5 w-[44px] min-w-[44px]">
                    <div className="w-10 h-[60px] shrink-0">
                      {t.poster_path ? (
                        <img
                          src={posterUrl(t.poster_path, "w92") || ""}
                          alt=""
                          className="w-10 h-[60px] object-cover rounded-sm block"
                        />
                      ) : (
                        <div className="w-10 h-[60px] bg-background rounded-sm" />
                      )}
                    </div>
                  </Td>
                  <Td>
                    <Link
                      to="/title/$id"
                      params={{ id: t.id }}
                      className="font-medium hover:text-primary"
                    >
                      {t.title}
                    </Link>
                  </Td>
                  <Td className="text-muted-foreground">{t.media_type === "tv" ? "Show" : "Movie"}</Td>
                  <Td className="text-muted-foreground text-xs">
                    {t.genres?.slice(0, 2).join(", ") || "—"}
                  </Td>
                  <Td className="text-right mono text-muted-foreground">{t.year ?? "—"}</Td>
                  <Td className="text-right mono text-muted-foreground">{fmtRuntime(t.runtime_minutes)}</Td>
                  <Td className="text-right mono">{t.imdb_rating ?? "—"}</Td>
                  <Td className="text-right mono">{t.rotten_tomatoes != null ? `${t.rotten_tomatoes}%` : "—"}</Td>
                  <Td className="text-right mono">{t.metacritic ?? "—"}</Td>
                  <Td>
                    <StarRating
                      value={(t as any).my_rating ?? null}
                      size={14}
                      onChange={(v) => update.mutate({ id: t.id, patch: { my_rating: v } as any })}
                    />
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      {(t.streaming as any[])?.slice(0, 4).map((p, i) => (
                        <img
                          key={i}
                          src={p.logo}
                          alt={p.provider}
                          title={p.provider}
                          className="w-5 h-5 rounded-sm"
                        />
                      ))}
                      {!(t.streaming as any[])?.length && <span className="text-muted-foreground text-xs">—</span>}
                    </div>
                  </Td>
                  <Td className="text-muted-foreground">{t.recommended_by || "—"}</Td>
                  <Td className="text-right">
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={t.priority ?? 5}
                      onChange={(e) => {
                        const v = Math.max(1, Math.min(10, parseInt(e.target.value) || 5));
                        update.mutate({ id: t.id, patch: { priority: v } });
                      }}
                      className="w-12 text-right bg-transparent border-0 mono text-primary focus:outline-none focus:bg-background focus:border focus:border-primary/50 rounded-sm px-1"
                    />
                  </Td>
                  <Td>
                    <select
                      value={t.status}
                      onChange={(e) =>
                        update.mutate({ id: t.id, patch: { status: e.target.value as Status } })
                      }
                      className={cn(
                        "bg-transparent text-xs border border-transparent rounded-sm px-1.5 py-0.5 focus:outline-none focus:border-border cursor-pointer",
                        t.status === "Watchlist" && "text-muted-foreground",
                        t.status === "Watching" && "text-primary",
                        t.status === "Watched" && "text-emerald-400/80",
                        t.status === "Dropped" && "text-destructive/80",
                      )}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s} className="bg-surface text-foreground">{s}</option>
                      ))}
                    </select>
                  </Td>
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={14} className="text-center py-12 text-muted-foreground text-sm">
                    Nothing here yet. Search above to add a title.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Th({
  children,
  className,
  sortable,
  onClick,
  active,
  dir,
}: {
  children: React.ReactNode;
  className?: string;
  sortable?: boolean;
  onClick?: () => void;
  active?: boolean;
  dir?: "asc" | "desc";
}) {
  return (
    <th
      onClick={onClick}
      className={cn(
        "px-3 py-2 font-medium select-none",
        sortable && "cursor-pointer hover:text-foreground",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortable && (active ? (dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-30" />)}
      </span>
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2 align-middle whitespace-nowrap", className)}>{children}</td>;
}

function Chip({
  active, onClick, children,
}: { active?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-2.5 py-1 text-xs rounded-sm border transition-colors",
        active
          ? "bg-primary/15 text-primary border-primary/40"
          : "bg-surface text-muted-foreground border-border hover:text-foreground hover:bg-surface-hover",
      )}
    >
      {children}
    </button>
  );
}

function Divider() { return <div className="w-px h-4 bg-border mx-1" />; }

function Select({
  label, value, onChange, options,
}: { label: string; value: string | null; onChange: (v: string | null) => void; options: string[] }) {
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn(
        "px-2.5 py-1 text-xs rounded-sm border bg-surface cursor-pointer hover:bg-surface-hover focus:outline-none",
        value ? "border-primary/40 text-primary" : "border-border text-muted-foreground",
      )}
    >
      <option value="">{label}</option>
      {options.map((o) => <option key={o} value={o} className="bg-surface text-foreground">{o}</option>)}
    </select>
  );
}
