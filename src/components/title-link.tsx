import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import type { TitleListItem } from "@/lib/titles";

// Link to a title's detail page. Rows that are still being saved (optimistic
// quick-add) have a temporary id, so they render as a dimmed, non-clickable box.
export function TitleLink({
  title,
  className,
  children,
}: {
  title: Pick<TitleListItem, "id" | "_pending">;
  className?: string;
  children: React.ReactNode;
}) {
  if (title._pending) {
    return (
      <div className={cn(className, "opacity-60 animate-pulse")} aria-busy="true" data-pending>
        {children}
      </div>
    );
  }
  return (
    <Link to="/title/$id" params={{ id: title.id }} className={className}>
      {children}
    </Link>
  );
}
