import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutGrid, List, Moon, Search, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { SEARCH_INPUT_ID } from "@/components/title-search";

const items = [
  { to: "/", label: "Search", icon: Search },
  { to: "/library", label: "Library", icon: List },
  { to: "/tonight", label: "Tonight", icon: Moon },
  { to: "/party", label: "Party", icon: Users },
  { to: "/browse", label: "Browse", icon: LayoutGrid },
] as const;

// Phone-only navigation, fixed to the bottom of the screen (thumb reach).
export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <nav
      aria-label="Main"
      className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const { to, label, icon: Icon } = item;
          const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              onClick={() => {
                // Already on the home page: tapping "Search" jumps to the search box.
                if (to === "/" && pathname === "/") {
                  window.scrollTo({ top: 0 });
                  document.getElementById(SEARCH_INPUT_ID)?.focus();
                }
              }}
              className={cn(
                "h-14 flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors",
                active ? "text-primary" : "text-muted-foreground active:text-foreground",
              )}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2 : 1.75} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
