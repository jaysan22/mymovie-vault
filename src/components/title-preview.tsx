import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronUp, Loader2, Maximize2, Play, Plus } from "lucide-react";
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

// The sheet opens part-way (poster, title, synopsis, one button). Pull it up
// for the rest: trailer, where to watch, cast. Opening it never changes your vault.
const SNAPS = [0.62, 1];

export function PreviewProvider({ children }: { children: React.ReactNode }) {
  const [item, setItem] = useState<PreviewItem | null>(null);
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState<number | string | null>(SNAPS[0]);
  const show = useCallback((i: PreviewItem) => {
    setItem(i);
    setSnap(SNAPS[0]);
    setOpen(true);
  }, []);
  const expanded = snap === 1;
  return (
    <PreviewCtx.Provider value={show}>
      {children}
      <Drawer
        open={open}
        onOpenChange={setOpen}
        snapPoints={SNAPS}
        activeSnapPoint={snap}
        setActiveSnapPoint={setSnap}
        fadeFromIndex={0}
      >
        <DrawerContent className="mx-auto h-[96svh] max-w-lg border-white/10 bg-surface">
          {item && (
            <PreviewBody
              key={`${item.media_type}-${item.tmdb_id}`}
              item={item}
              expanded={expanded}
              onExpand={() => setSnap(1)}
              onDone={() => setOpen(false)}
            />
          )}
        </DrawerContent>
      </Drawer>
    </PreviewCtx.Provider>
  );
}

function PreviewBody({
  item,
  expanded,
  onExpand,
  onDone,
}: {
  item: PreviewItem;
  expanded: boolean;
  onExpand: () => void;
  onDone: () => void;
}) {
  const { data: p, isPending } = usePreviewQuery(item);
  const { data: library = [] } = useTitlesQuery();
  const quickAdd = useQuickAdd();
  const navigate = useNavigate();
  const saved = library.find((t) => titleKey(t) === titleKey(item));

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
    // Only scrolls once pulled all the way up; before that, dragging moves the sheet.
    <div className={cn("min-h-0 flex-1 pb-8", expanded ? "overflow-y-auto" : "overflow-hidden")}>
      {/* Backdrop + poster */}
      <div className="relative h-36 overflow-hidden bg-background">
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

      <div className="space-y-4 px-5 pt-4">
        {/* One clear action, up top so it's visible before you pull the sheet up. */}
        <div className="flex items-center gap-2">
          {saved ? (
            <>
              <span className="inline-flex flex-1 items-center gap-1.5 text-sm text-emerald-400/90">
                <Check className="h-4 w-4" /> In your vault
              </span>
              <button
                onClick={() => {
                  if (saved._pending) return;
                  onDone();
                  navigate({ to: "/title/$id", params: { id: saved.id } });
                }}
                disabled={!!saved._pending}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 px-4 text-sm hover:bg-surface-hover disabled:opacity-50"
              >
                <Maximize2 className="h-4 w-4" /> Open full page
              </button>
            </>
          ) : (
            <button
              onClick={() => void quickAdd(item)}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground active:scale-[0.98] transition"
            >
              <Plus className="h-4 w-4" /> Add to vault
            </button>
          )}
        </div>

        {genres.length > 0 && (
          <div className="text-xs text-muted-foreground">{genres.slice(0, 4).join(" · ")}</div>
        )}
        {overview ? (
          <p
            className={cn(
              "text-sm leading-relaxed text-foreground/85",
              !expanded && "line-clamp-4",
            )}
          >
            {overview}
          </p>
        ) : isPending ? (
          <div className="h-16 animate-pulse rounded-md bg-background/60" />
        ) : null}

        {!expanded && (
          <button
            onClick={onExpand}
            className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ChevronUp className="h-3.5 w-3.5" /> Trailer, where to watch and cast
          </button>
        )}

        {expanded && (
          <div className="space-y-6 pt-2 animate-rise">
            {p?.trailer_key ? (
              <Trailer videoKey={p.trailer_key} />
            ) : isPending ? (
              <div className="aspect-video animate-pulse rounded-xl bg-background/60" />
            ) : null}

            <WatchOptions
              title={item.title}
              year={item.year}
              streaming={p?.streaming}
              loading={isPending}
            />

            {p && (p.director || p.cast.length > 0) && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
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
                    <dd className="text-foreground/85">{p.cast.slice(0, 6).join(", ")}</dd>
                  </>
                )}
              </dl>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// The trailer plays right in the sheet. Until you tap, it's just a picture,
// so YouTube isn't loaded for every title you look at.
function Trailer({ videoKey }: { videoKey: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Trailer</h3>
      <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&playsinline=1&rel=0`}
            title="Trailer"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button
            onClick={() => setPlaying(true)}
            aria-label="Play trailer"
            className="group absolute inset-0"
          >
            <img
              src={`https://i.ytimg.com/vi/${videoKey}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100"
            />
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-black/60 backdrop-blur">
                <Play className="ml-0.5 h-6 w-6 fill-white text-white" />
              </span>
            </span>
          </button>
        )}
      </div>
    </section>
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
