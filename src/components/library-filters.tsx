import { ArrowDown, ArrowUp, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { STATUSES } from "@/lib/titles";
import type { LibraryFilters, SortKey } from "@/hooks/use-library-filters";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "created_at", label: "Date added" },
  { key: "priority", label: "Priority" },
  { key: "title", label: "Title" },
  { key: "year", label: "Year" },
  { key: "runtime_minutes", label: "Runtime" },
  { key: "imdb_rating", label: "IMDb" },
  { key: "rotten_tomatoes", label: "Rotten Tomatoes" },
  { key: "metacritic", label: "Metacritic" },
  { key: "my_rating", label: "My rating" },
  { key: "recommended_by", label: "Recommended by" },
  { key: "status", label: "Status" },
];

export function LibraryFilterBar({ f, mobile }: { f: LibraryFilters; mobile: boolean }) {
  const count = (
    <div className="text-xs text-muted-foreground mono shrink-0">
      {f.sorted.length} {f.sorted.length === 1 ? "title" : "titles"}
    </div>
  );

  const quickChips = (
    <>
      <Chip active={f.type === "all"} onClick={() => f.setType("all")}>
        All
      </Chip>
      <Chip active={f.type === "movie"} onClick={() => f.setType("movie")}>
        Movies
      </Chip>
      <Chip active={f.type === "tv"} onClick={() => f.setType("tv")}>
        Shows
      </Chip>
      <Divider />
      {STATUSES.map((s) => (
        <Chip
          key={s}
          active={f.statusFilter === s}
          onClick={() => f.setStatusFilter(f.statusFilter === s ? "all" : s)}
        >
          {s}
        </Chip>
      ))}
      <Divider />
      <Chip active={f.shortOnly} onClick={() => f.setShortOnly(!f.shortOnly)}>
        Under 2h
      </Chip>
    </>
  );

  const selects = (
    <>
      {f.providers.length > 0 && (
        <Select
          label="Streaming"
          value={f.provider}
          onChange={f.setProvider}
          options={f.providers}
        />
      )}
      {f.genres.length > 0 && (
        <Select label="Genre" value={f.genre} onChange={f.setGenre} options={f.genres} />
      )}
      {f.recommenders.length > 0 && (
        <Select
          label="Recommended by"
          value={f.recommender}
          onChange={f.setRecommender}
          options={f.recommenders}
        />
      )}
    </>
  );

  const clear = f.hasFilter && (
    <button
      onClick={f.clearFilters}
      className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 shrink-0 h-9 md:h-auto px-1"
    >
      <X className="w-3 h-3" /> Clear
    </button>
  );

  if (!mobile) {
    return (
      <div className="flex flex-wrap gap-1.5 items-center">
        {quickChips}
        {selects}
        {clear}
        <div className="ml-auto">{count}</div>
      </div>
    );
  }

  // Phones: one swipeable row of chips, everything else in a bottom drawer.
  const extraActive = [f.provider, f.genre, f.recommender].filter(Boolean).length;
  return (
    <div className="space-y-2">
      <div className="-mx-4 px-4 flex gap-1.5 items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Drawer>
          <DrawerTrigger asChild>
            <button
              className={cn(
                "h-9 px-3 text-xs rounded-sm border inline-flex items-center gap-1.5 shrink-0",
                extraActive
                  ? "bg-primary/15 text-primary border-primary/40"
                  : "bg-surface text-muted-foreground border-border",
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters & sort{extraActive ? ` · ${extraActive}` : ""}
            </button>
          </DrawerTrigger>
          <DrawerContent className="bg-surface pb-[env(safe-area-inset-bottom)]">
            <DrawerHeader>
              <DrawerTitle>Filters & sort</DrawerTitle>
            </DrawerHeader>
            <div className="px-4 pb-6 space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs text-muted-foreground">Sort by</div>
                <div className="flex gap-2">
                  <select
                    value={f.sortKey}
                    onChange={(e) => f.setSort(e.target.value as SortKey)}
                    className="flex-1 h-11 px-3 text-sm rounded-sm border border-border bg-background"
                  >
                    {SORT_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => f.setSortDir(f.sortDir === "asc" ? "desc" : "asc")}
                    aria-label={f.sortDir === "asc" ? "Ascending" : "Descending"}
                    className="h-11 w-11 grid place-items-center rounded-sm border border-border bg-background"
                  >
                    {f.sortDir === "asc" ? (
                      <ArrowUp className="w-4 h-4" />
                    ) : (
                      <ArrowDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              <div className="grid gap-2 [&_select]:h-11 [&_select]:text-sm [&_select]:w-full">
                {selects}
              </div>
              <div className="flex items-center justify-between pt-2">
                {clear || <span />}
                <DrawerClose asChild>
                  <button className="h-11 px-6 rounded-sm bg-primary text-primary-foreground text-sm font-medium">
                    Show {f.sorted.length}
                  </button>
                </DrawerClose>
              </div>
            </div>
          </DrawerContent>
        </Drawer>
        {quickChips}
        {clear}
      </div>
      {count}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-9 md:h-auto px-3 md:px-2.5 md:py-1 text-xs rounded-sm border transition-colors shrink-0",
        active
          ? "bg-primary/15 text-primary border-primary/40"
          : "bg-surface text-muted-foreground border-border hover:text-foreground hover:bg-surface-hover",
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <div className="w-px h-4 bg-border mx-1 shrink-0" />;
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  options: string[];
}) {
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
      {options.map((o) => (
        <option key={o} value={o} className="bg-surface text-foreground">
          {o}
        </option>
      ))}
    </select>
  );
}
