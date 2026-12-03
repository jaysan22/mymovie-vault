import { posterUrl, type TitleListItem } from "@/lib/titles";
import { TitleLink } from "@/components/title-link";

export function PosterCard({ title }: { title: TitleListItem }) {
  return (
    <TitleLink title={title} className="group block w-[24vw] max-w-[140px] sm:w-[140px] md:w-[160px] sm:max-w-none shrink-0">
      <div className="relative w-full aspect-[2/3] rounded-md overflow-hidden border border-border bg-surface">
        {title.poster_path ? (
          <img
            src={posterUrl(title.poster_path, "w342") || ""}
            alt={title.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full grid place-items-center text-xs text-muted-foreground p-2 text-center">
            {title.title}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background/85 via-background/0 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <div className="mt-1.5 px-0.5">
        <div className="text-xs font-medium truncate group-hover:text-primary transition-colors">
          {title.title}
        </div>
        <div className="text-[10px] text-muted-foreground mono">
          {title.year ?? "—"}
          {title.media_type === "tv" ? " · Show" : ""}
        </div>
      </div>
    </TitleLink>
  );
}
