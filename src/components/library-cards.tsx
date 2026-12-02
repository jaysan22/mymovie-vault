import { cn } from "@/lib/utils";
import {
  fmtRuntime,
  posterUrl,
  statusClass,
  streamingOf,
  STATUSES,
  type Status,
  type TitleListItem,
} from "@/lib/titles";
import { TitleLink } from "@/components/title-link";
import { useUpdateTitle } from "@/hooks/use-titles-store";

// Phone layout for the library: one compact row per title instead of the
// 14-column table. Tap the row to open it; tap the status pill to change it.
export function LibraryCards({ rows }: { rows: TitleListItem[] }) {
  const update = useUpdateTitle();

  if (rows.length === 0) {
    return (
      <div className="border border-dashed border-border rounded-md py-12 text-center text-sm text-muted-foreground">
        Nothing here yet. Search above to add a title.
      </div>
    );
  }

  return (
    <ul className="border border-border rounded-md bg-surface divide-y divide-border overflow-hidden">
      {rows.map((t) => {
        const streaming = streamingOf(t);
        return (
          // content-visibility lets the browser skip off-screen rows (cheap "virtualisation").
          <li
            key={t.id}
            className="flex items-center gap-3 pl-3 pr-2 py-2 [content-visibility:auto] [contain-intrinsic-size:auto_76px]"
          >
            <TitleLink title={t} className="flex flex-1 min-w-0 items-center gap-3">
              {t.poster_path ? (
                <img
                  src={posterUrl(t.poster_path, "w92") || ""}
                  alt=""
                  width={40}
                  height={60}
                  loading="lazy"
                  decoding="async"
                  className="w-10 h-[60px] object-cover rounded-sm bg-background shrink-0"
                />
              ) : (
                <div className="w-10 h-[60px] rounded-sm bg-background shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{t.title}</div>
                <div className="text-xs text-muted-foreground mono truncate">
                  {[
                    t.year,
                    t.runtime_minutes ? fmtRuntime(t.runtime_minutes) : null,
                    t.media_type === "tv" ? "Show" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </div>
                {streaming.length > 0 && (
                  <div className="flex gap-1 mt-1">
                    {streaming.slice(0, 3).map((p) => (
                      <img
                        key={p.provider}
                        src={p.logo}
                        alt={p.provider}
                        title={p.provider}
                        width={16}
                        height={16}
                        loading="lazy"
                        decoding="async"
                        className="w-4 h-4 rounded-[3px]"
                      />
                    ))}
                    {streaming.length > 3 && (
                      <span className="text-[10px] text-muted-foreground mono leading-4">
                        +{streaming.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </TitleLink>
            {/* Native select = the phone's own picker: fast and familiar. */}
            <select
              value={t.status}
              disabled={t._pending}
              aria-label={`Status of ${t.title}`}
              onChange={(e) =>
                update.mutate({ id: t.id, patch: { status: e.target.value as Status } })
              }
              className={cn(
                "h-9 shrink-0 appearance-none rounded-full border border-border bg-background px-3 text-xs text-center",
                statusClass(t.status),
              )}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s} className="bg-surface text-foreground">
                  {s}
                </option>
              ))}
            </select>
          </li>
        );
      })}
    </ul>
  );
}
