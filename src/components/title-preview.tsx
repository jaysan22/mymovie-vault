import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, Loader2, Maximize2, Play, Plus } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { previewTitleFn } from "@/lib/titles.functions";
import {
  fmtRuntime,
  posterUrl,
  titleKey,
  type SearchHit,
  type StreamingProvider,
} from "@/lib/titles";
import { justWatchUrl, serviceName, servicesFor, watchUrl } from "@/lib/services";
import { useQuickAdd, useTitlesQuery } from "@/hooks/use-titles-store";
import { useSettings } from "@/hooks/use-settings";

// Anything with these fields can be previewed: search hits, suggestions, deck cards.
export type PreviewItem = SearchHit & {
  overview?: string | null;
  genres?: string[];
  rating?: number | null;
};

type Preview = Awaited<ReturnType<typeof previewTitleFn>>;

// TMDB details for one title (no OMDb), cached for an hour.
export function usePreviewQuery(item: Pick<SearchHit, "tmdb_id" | "media_type"> | null) {
  return useQuery({
    queryKey: ["preview", item?.media_type, item?.tmdb_id],
    queryFn: () =>
      previewTitleFn({
        data: { tmdbId: item!.tmdb_id, mediaType: item!.media_type },
      }) as Promise<Preview>,
    enabled: !!item,
    staleTime: 60 * 60_000,
  });
}

// ---------- Open the sheet from anywhere ----------

const PreviewCtx = createContext<(item: PreviewItem) => void>(() => {});
export const usePreview = () => useContext(PreviewCtx);

export function PreviewProvider({ children }: { children: React.ReactNode }) {
  const [item, setItem] = useState<PreviewItem | null>(null);
  const [open, setOpen] = useState(false);
  const show = useCallback((i: PreviewItem) => {
    setItem(i);
    setOpen(true);
  }, []);
  return (
    <PreviewCtx.Provider value={show}>
      {children}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-h-[92svh] max-w-lg border-white/10 bg-surface">
          {item && <PreviewBody item={item} onDone={() => setOpen(false)} />}
        </DrawerContent>
      </Drawer>
    </PreviewCtx.Provider>
  );
}

function PreviewBody({ item, onDone }: { item: PreviewItem; onDone: () => void }) {
  const { data: p, isPending } = usePreviewQuery(item);
  const { data: library = [] } = useTitlesQuery();
  const quickAdd = useQuickAdd();
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const saved = library.find((t) => titleKey(t) === titleKey(item));

  async function openFull() {
    let id = saved && !saved._pending ? saved.id : null;
    if (!id) {
      setOpening(true);
      id = await quickAdd(item);
      setOpening(false);
    }
    if (!id) return;
    onDone();
    navigate({ to: "/title/$id", params: { id } });
  }

  const overview = p?.synopsis ?? item.overview ?? null;
  const genres = p?.genres ?? item.genres ?? [];
  const rating = p?.imdb_rating ?? item.rating ?? null;
  const meta = [
    item.year,
    p?.runtime_minutes ? fmtRuntime(p.runtime_minutes) : null,
    item.media_type === "tv" ? "Series" : "Film",
  ]
    .filter(Boolean)
    .join("  ·  ");

  return (
    <div className="overflow-y-auto">
      {/* Backdrop + poster */}
      <div className="relative h-40 overflow-hidden rounded-t-[10px] bg-background">
        {p?.backdrop_path && (
          <img
            src={posterUrl(p.backdrop_path, "w780") || ""}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-60 animate-rise"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-transparent" />
      </div>
      <div className="relative -mt-20 flex gap-4 px-5">
        <div className="w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-background shadow-2xl aspect-[2/3]">
          {item.poster_path && (
            <img
              src={posterUrl(item.poster_path, "w185") || ""}
              alt=""
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="min-w-0 self-end pb-1">
          <DrawerTitle className="text-xl font-semibold leading-tight tracking-tight text-balance">
            {item.title}
          </DrawerTitle>
          <DrawerDescription className="mt-1 text-[11px] mono text-muted-foreground">
            {meta}
            {rating ? `  ·  ★ ${rating}` : ""}
          </DrawerDescription>
        </div>
      </div>

      <div className="space-y-5 px-5 pb-4 pt-4">
        {genres.length > 0 && (
          <div className="text-xs text-muted-foreground">{genres.slice(0, 4).join(" · ")}</div>
        )}
        {overview ? (
          <p className="text-sm leading-relaxed text-foreground/85">{overview}</p>
        ) : isPending ? (
          <div className="h-16 animate-pulse rounded-md bg-background/60" />
        ) : null}

        {p && (p.director || p.cast.length > 0) && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {p.director && (
              <>
                <dt className="text-muted-foreground">
                  {item.media_type === "tv" ? "Created by" : "Director"}
                </dt>
                <dd>{p.director}</dd>
              </>
            )}
            {p.cast.length > 0 && (
              <>
                <dt className="text-muted-foreground">Cast</dt>
                <dd className="text-foreground/85">{p.cast.slice(0, 4).join(", ")}</dd>
              </>
            )}
          </dl>
        )}

        <WatchOptions
          title={item.title}
          year={item.year}
          streaming={p?.streaming}
          loading={isPending}
          trailerKey={p?.trailer_key}
        />
      </div>

      {/* Actions. "Full page" opens the real title page (rating, notes, who
          recommended it); a title has to be in your vault to have one. */}
      <div className="sticky bottom-0 flex gap-2 border-t border-white/5 bg-surface/95 px-5 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur">
        {saved ? (
          <span className="inline-flex flex-1 items-center gap-1.5 text-sm text-emerald-400/90">
            <Check className="h-4 w-4" /> In your vault
          </span>
        ) : (
          <button
            onClick={() => {
              void quickAdd(item);
              onDone();
            }}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground active:scale-[0.98] transition"
          >
            <Plus className="h-4 w-4" /> Add to vault
          </button>
        )}
        <button
          onClick={() => void openFull()}
          disabled={opening || !!saved?._pending}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/10 px-4 text-sm hover:bg-surface-hover disabled:opacity-50"
        >
          {opening ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
          Full page
        </button>
      </div>
    </div>
  );
}

// "Where to watch": a link per big service the title streams on.
export function WatchOptions({
  title,
  year,
  streaming,
  loading,
  trailerKey,
  className,
}: {
  title: string;
  year: number | null;
  streaming: StreamingProvider[] | undefined;
  loading?: boolean;
  trailerKey?: string | null;
  className?: string;
}) {
  const { services: mine } = useSettings();
  // Your own services first (highlighted); the rest still show.
  const services = useMemo(() => {
    const all = servicesFor(streaming ?? []);
    return [...all.filter((s) => mine.includes(s)), ...all.filter((s) => !mine.includes(s))];
  }, [streaming, mine]);
  return (
    <section className={cn("space-y-2", className)}>
      <h3 className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
        Where to watch
      </h3>
      {loading && !streaming ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : (
        <div className="flex flex-wrap gap-2">
          {services.map((id) => (
            <ExternalChip
              key={id}
              href={watchUrl(id, title, year)}
              primary={!mine.length || mine.includes(id)}
            >
              {serviceName(id)}
              {mine.includes(id) && <span className="text-[10px] opacity-70">· yours</span>}
            </ExternalChip>
          ))}
          {trailerKey && (
            <ExternalChip href={`https://www.youtube.com/watch?v=${trailerKey}`}>
              <Play className="h-3 w-3 fill-current" /> Trailer
            </ExternalChip>
          )}
          <ExternalChip href={justWatchUrl(title, year)}>
            {services.length ? "Other options" : "Find where to watch"}
          </ExternalChip>
        </div>
      )}
      {!loading && streaming && !services.length && (
        <p className="text-xs text-muted-foreground">
          Not on a major subscription service in the US right now.
        </p>
      )}
    </section>
  );
}

function ExternalChip({
  href,
  primary,
  children,
}: {
  href: string;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs transition active:scale-95",
        primary
          ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
          : "border-white/10 text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
      <ArrowUpRight className="h-3 w-3 opacity-70" />
    </a>
  );
}
