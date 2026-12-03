import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Trash2, Star } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StarRating } from "@/components/star-rating";
import { SimilarTitles } from "@/components/similar-titles";
import {
  posterUrl,
  backdropUrl,
  fmtRuntime,
  streamingOf,
  STATUSES,
  type Title,
  type Status,
} from "@/lib/titles";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useTitleDetail, useUpdateTitle, useDeleteTitle } from "@/hooks/use-titles-store";

export const Route = createFileRoute("/title/$id")({
  component: Detail,
  errorComponent: ({ error }) => (
    <AppShell>
      <div className="max-w-md mx-auto py-20 text-center">
        <h2 className="text-lg font-semibold">Could not load title</h2>
        <p className="text-sm text-muted-foreground mt-2">{error instanceof Error ? error.message : "Something went wrong"}</p>
        <Link to="/library" className="text-primary text-sm mt-4 inline-block">Back to library</Link>
      </div>
    </AppShell>
  ),
  notFoundComponent: () => (
    <AppShell>
      <div className="max-w-md mx-auto py-20 text-center">
        <h2 className="text-lg font-semibold">Title not found</h2>
        <Link to="/library" className="text-primary text-sm mt-4 inline-block">Back to library</Link>
      </div>
    </AppShell>
  ),
});

function Detail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { data: t, isPending } = useTitleDetail(id);

  const [recBy, setRecBy] = useState("");
  const [priority, setPriority] = useState(5);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<Status>("Watchlist");
  const [myRating, setMyRating] = useState<number | null>(null);

  useEffect(() => {
    if (!t) return;
    setRecBy(t.recommended_by ?? "");
    setPriority(t.priority ?? 5);
    setNotes(t.notes ?? "");
    setStatus(t.status as Status);
    setMyRating(t.my_rating ?? null);
    // Only reset the form when a different title is opened, not on every save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t?.id]);

  // The list row arrives first (no notes); fill notes in once the full row loads,
  // unless the user has already started typing.
  useEffect(() => {
    if (t?.notes != null) setNotes((cur) => cur || t.notes || "");
  }, [t?.notes]);

  const update = useUpdateTitle();
  const del = useDeleteTitle();

  function patch(p: Partial<Title>) {
    update.mutate({ id, patch: p });
  }

  if (!t) {
    return (
      <AppShell>
        {isPending ? (
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-8 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6">
            <Skeleton className="aspect-[2/3] w-40 md:w-full" />
            <div className="space-y-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-4 w-full max-w-xl" />
              <Skeleton className="h-4 w-5/6 max-w-xl" />
            </div>
          </div>
        ) : (
          <div className="py-20 text-center text-muted-foreground text-sm">
            Title not found in your library.
          </div>
        )}
      </AppShell>
    );
  }

  const streaming = streamingOf(t);

  const backdrop = backdropUrl(t.backdrop_path);

  return (
    <AppShell>
      <div className="relative">
        {backdrop && (
          <div className="absolute inset-x-0 top-0 h-56 sm:h-72 overflow-hidden border-b border-border pointer-events-none">
            <img src={backdrop} alt="" className="w-full h-full object-cover opacity-25" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/60 to-background" />
          </div>
        )}
        <div className={cn("relative mx-auto max-w-[1200px] px-4 sm:px-6 pb-12", backdrop ? "pt-24 sm:pt-32" : "py-8")}>
          <Link to="/library" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-4">
            <ArrowLeft className="w-3 h-3" /> Library
          </Link>

        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 lg:gap-8">
          <div>
            {t.poster_path ? (
              <img src={posterUrl(t.poster_path, "w500") || ""} alt="" className="w-full rounded-md border border-border" />
            ) : (
              <div className="aspect-[2/3] bg-surface rounded-md border border-border" />
            )}
          </div>

          <div className="space-y-5 min-w-0">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider mono">
                {t.media_type === "tv" ? "Show" : "Movie"}
                {t.year ? ` · ${t.year}` : ""}
                {t.runtime_minutes ? ` · ${fmtRuntime(t.runtime_minutes)}` : ""}
              </div>
              <h1 className="text-3xl font-semibold tracking-tight mt-1">{t.title}</h1>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {t.genres?.map(g => (
                  <span key={g} className="text-xs px-2 py-0.5 rounded-sm bg-surface border border-border text-muted-foreground">{g}</span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <Rating label="IMDb" value={t.imdb_rating != null ? t.imdb_rating.toString() : "—"} />
              <Rating label="Rotten Tomatoes" value={t.rotten_tomatoes != null ? `${t.rotten_tomatoes}%` : "—"} />
              <Rating label="Metacritic" value={t.metacritic != null ? t.metacritic.toString() : "—"} />
            </div>

            {t.synopsis && <p className="text-sm leading-relaxed text-foreground/85 max-w-2xl">{t.synopsis}</p>}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm max-w-2xl">
              {t.director && <Info label="Director">{t.director}</Info>}
              {t.cast?.length > 0 && <Info label="Cast" wide>{t.cast.slice(0, 6).join(", ")}</Info>}
            </div>

            {streaming.length > 0 && (
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Streaming</div>
                <div className="flex flex-wrap gap-2">
                  {streaming.map((p, i) => (
                    <div key={i} className="flex items-center gap-2 px-2 py-1 rounded-sm bg-surface border border-border text-xs">
                      <img src={p.logo} alt="" className="w-5 h-5 rounded-sm" />
                      {p.provider}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {t.trailer_key && (
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Trailer</div>
                <div className="aspect-video max-w-2xl rounded-md overflow-hidden border border-border bg-black">
                  <iframe
                    src={`https://www.youtube.com/embed/${t.trailer_key}`}
                    title="Trailer"
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full"
                  />
                </div>
              </div>
            )}

            <div className="bg-surface border border-border rounded-md p-4 sm:p-5 max-w-2xl space-y-4">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Your tracking</div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Recommended by">
                  <input
                    value={recBy}
                    onChange={(e) => setRecBy(e.target.value)}
                    onBlur={() => recBy !== (t.recommended_by ?? "") && patch({ recommended_by: recBy || null })}
                    placeholder="—"
                    className="w-full bg-background border border-border rounded-sm px-2 py-1.5 text-sm focus:outline-none focus:border-primary/60"
                  />
                </Field>
                <Field label="Status">
                  <select
                    value={status}
                    onChange={(e) => { const v = e.target.value as Status; setStatus(v); patch({ status: v }); }}
                    className="w-full bg-background border border-border rounded-sm px-2 py-1.5 text-sm focus:outline-none focus:border-primary/60"
                  >
                    {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
              </div>

              <Field label={`Priority — how excited are you? (${priority}/10)`}>
                <input
                  type="range" min={1} max={10} value={priority}
                  onChange={(e) => setPriority(parseInt(e.target.value))}
                  onMouseUp={() => patch({ priority })}
                  onTouchEnd={() => patch({ priority })}
                  className="w-full accent-primary"
                />
              </Field>

              <Field label={`My rating${myRating ? ` — ${myRating.toFixed(1)}/5` : ""}`}>
                <StarRating
                  value={myRating}
                  onChange={(v) => { setMyRating(v); if (v != null) setStatus("Watched"); patch({ my_rating: v }); }}
                  size={24}
                />
              </Field>

              {t.watched_at && (
                <div className="text-xs text-muted-foreground mono">
                  Watched on{" "}
                  <span className="text-foreground">
                    {new Date(t.watched_at).toLocaleDateString(undefined, {
                      year: "numeric", month: "short", day: "numeric",
                    })}
                  </span>
                </div>
              )}

              <Field label="Notes">
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => notes !== (t.notes ?? "") && patch({ notes: notes || null })}
                  rows={3}
                  placeholder="Anything to remember…"
                  className="w-full bg-background border border-border rounded-sm px-2 py-1.5 text-sm focus:outline-none focus:border-primary/60 resize-y"
                />
              </Field>
            </div>

            <div className="pt-2">
              <button
                onClick={() => {
                  if (confirm(`Remove "${t.title}" from your library?`)) {
                    del.mutate(id, { onSuccess: () => navigate({ to: "/library" }) });
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs text-destructive/80 hover:text-destructive"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove from library
              </button>
            </div>
          </div>
          </div>

          <SimilarTitles current={t} />
        </div>
      </div>

    </AppShell>
  );
}

function Rating({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-xl mono font-medium mt-0.5 flex items-center gap-1">
        {value !== "—" && <Star className="w-3.5 h-3.5 text-primary fill-primary" />}
        {value}
      </div>
    </div>
  );
}

function Info({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-sm mt-0.5">{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs text-muted-foreground mb-1.5">{label}</div>
      {children}
    </label>
  );
}
