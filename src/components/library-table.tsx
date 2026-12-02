import { useEffect, useState } from "react";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  posterUrl,
  fmtRuntime,
  statusClass,
  streamingOf,
  STATUSES,
  type Status,
  type TitleListItem,
} from "@/lib/titles";
import { StarRating } from "@/components/star-rating";
import { TitleLink } from "@/components/title-link";
import { useUpdateTitle } from "@/hooks/use-titles-store";
import type { LibraryFilters, SortKey } from "@/hooks/use-library-filters";

// Desktop spreadsheet view. Filtering/sorting state lives in useLibraryFilters.
export function LibraryTable({ f }: { f: LibraryFilters }) {
  const update = useUpdateTitle();
  const rows = f.sorted;

  const sortTh = (k: SortKey, label: string, className?: string) => (
    <Th
      sortable
      onClick={() => f.toggleSort(k)}
      active={f.sortKey === k}
      dir={f.sortDir}
      className={className}
    >
      {label}
    </Th>
  );

  return (
    <div className="border border-border rounded-md overflow-hidden bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground bg-background/40">
              <Th className="w-[44px] min-w-[44px]">&nbsp;</Th>
              {sortTh("title", "Title")}
              {sortTh("media_type", "Type")}
              <Th>Genre</Th>
              {sortTh("year", "Year", "text-right")}
              {sortTh("runtime_minutes", "Runtime", "text-right")}
              {sortTh("imdb_rating", "IMDb", "text-right")}
              {sortTh("rotten_tomatoes", "RT", "text-right")}
              {sortTh("metacritic", "MC", "text-right")}
              {sortTh("my_rating", "My Rating")}
              <Th>Streaming</Th>
              {sortTh("recommended_by", "Rec by")}
              {sortTh("priority", "Priority", "text-right")}
              {sortTh("status", "Status")}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const streaming = streamingOf(t);
              return (
                <tr key={t.id} className="border-t border-border hover:bg-surface-hover group">
                  <Td className="py-1.5 w-[44px] min-w-[44px]">
                    <div className="w-10 h-[60px] shrink-0">
                      {t.poster_path ? (
                        <img
                          src={posterUrl(t.poster_path, "w92") || ""}
                          alt=""
                          width={40}
                          height={60}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-[60px] object-cover rounded-sm block"
                        />
                      ) : (
                        <div className="w-10 h-[60px] bg-background rounded-sm" />
                      )}
                    </div>
                  </Td>
                  <Td>
                    <TitleLink title={t} className="font-medium hover:text-primary">
                      {t.title}
                    </TitleLink>
                  </Td>
                  <Td className="text-muted-foreground">
                    {t.media_type === "tv" ? "Show" : "Movie"}
                  </Td>
                  <Td className="text-muted-foreground text-xs">
                    {t.genres?.slice(0, 2).join(", ") || "—"}
                  </Td>
                  <Td className="text-right mono text-muted-foreground">{t.year ?? "—"}</Td>
                  <Td className="text-right mono text-muted-foreground">
                    {fmtRuntime(t.runtime_minutes)}
                  </Td>
                  <Td className="text-right mono">{t.imdb_rating ?? "—"}</Td>
                  <Td className="text-right mono">
                    {t.rotten_tomatoes != null ? `${t.rotten_tomatoes}%` : "—"}
                  </Td>
                  <Td className="text-right mono">{t.metacritic ?? "—"}</Td>
                  <Td>
                    <StarRating
                      value={t.my_rating ?? null}
                      size={14}
                      readOnly={t._pending}
                      onChange={(v) => update.mutate({ id: t.id, patch: { my_rating: v } })}
                    />
                  </Td>
                  <Td>
                    <div className="flex gap-1">
                      {streaming.slice(0, 4).map((p) => (
                        <img
                          key={p.provider}
                          src={p.logo}
                          alt={p.provider}
                          title={p.provider}
                          width={20}
                          height={20}
                          loading="lazy"
                          decoding="async"
                          className="w-5 h-5 rounded-sm"
                        />
                      ))}
                      {streaming.length === 0 && (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </div>
                  </Td>
                  <Td className="text-muted-foreground">{t.recommended_by || "—"}</Td>
                  <Td className="text-right">
                    <PriorityInput
                      value={t.priority ?? 5}
                      disabled={t._pending}
                      onSave={(v) => update.mutate({ id: t.id, patch: { priority: v } })}
                    />
                  </Td>
                  <Td>
                    <select
                      value={t.status}
                      disabled={t._pending}
                      onChange={(e) =>
                        update.mutate({ id: t.id, patch: { status: e.target.value as Status } })
                      }
                      className={cn(
                        "bg-transparent text-xs border border-transparent rounded-sm px-1.5 py-0.5 focus:outline-none focus:border-border cursor-pointer",
                        statusClass(t.status),
                      )}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s} className="bg-surface text-foreground">
                          {s}
                        </option>
                      ))}
                    </select>
                  </Td>
                </tr>
              );
            })}
            {rows.length === 0 && (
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
  );
}

// Priority 1–10. Typing only changes the box; it saves on blur or Enter
// (previously every keystroke was a database write).
function PriorityInput({
  value,
  disabled,
  onSave,
}: {
  value: number;
  disabled?: boolean;
  onSave: (v: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  function commit() {
    const v = Math.max(1, Math.min(10, parseInt(draft) || value));
    setDraft(String(v));
    if (v !== value) onSave(v);
  }

  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={10}
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(String(value));
          e.currentTarget.blur();
        }
      }}
      className="w-12 text-right bg-transparent border-0 mono text-primary focus:outline-none focus:bg-background focus:border focus:border-primary/50 rounded-sm px-1"
    />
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
        {sortable &&
          (active ? (
            dir === "asc" ? (
              <ArrowUp className="w-3 h-3" />
            ) : (
              <ArrowDown className="w-3 h-3" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 opacity-30" />
          ))}
      </span>
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2 align-middle whitespace-nowrap", className)}>{children}</td>;
}
