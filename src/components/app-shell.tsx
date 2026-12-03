import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { AuthDialog } from "@/components/auth-dialog";
import { BottomNav } from "@/components/bottom-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, loading } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  const nav = [
    { to: "/", label: "Dashboard" },
    { to: "/library", label: "Library" },
    { to: "/browse", label: "Browse" },
    { to: "/tonight", label: "Tonight" },
    { to: "/party", label: "Party Swipe" },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 h-14 flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-sm bg-primary grid place-items-center">
              <span className="text-primary-foreground text-[10px] font-bold tracking-tighter">
                MV
              </span>
            </div>
            <span className="font-semibold tracking-tight">MovieVault</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1 text-sm">
            {nav.map((n) => {
              const active = n.to === "/" ? pathname === "/" : pathname.startsWith(n.to);
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={cn(
                    "px-3 py-1.5 rounded-sm transition-colors",
                    active
                      ? "text-foreground bg-surface-hover"
                      : "text-muted-foreground hover:text-foreground hover:bg-surface",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {loading ? null : user ? (
              <Link
                to="/settings"
                title="Settings"
                aria-label="Settings"
                className="inline-flex items-center justify-center gap-2 text-xs min-w-10 h-10 md:h-auto md:min-w-0 px-2.5 py-1.5 rounded-sm text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
              >
                <span className="hidden sm:inline mono truncate max-w-[180px]">{user.email}</span>
                <span className="grid place-items-center w-7 h-7 rounded-full bg-primary/15 text-primary text-xs font-semibold uppercase">
                  {user.email?.[0] ?? "?"}
                </span>
              </Link>
            ) : (
              <>
                <Link
                  to="/settings"
                  title="Settings"
                  aria-label="Settings"
                  className="grid place-items-center w-10 h-10 rounded-sm text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
                >
                  <Settings className="w-4 h-4" />
                </Link>
                <button
                  onClick={() => setAuthOpen(true)}
                  className="text-xs h-9 md:h-auto px-3 py-1.5 rounded-sm bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      {/* Bottom padding on phones so content isn't hidden behind the bottom nav. */}
      <main className="flex-1 pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
        {/* Required by the TMDB and JustWatch terms of use. */}
        <footer className="px-4 py-6 text-center text-[10px] text-muted-foreground/70">
          Movie & show data from{" "}
          <a
            href="https://www.themoviedb.org"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            TMDB
          </a>{" "}
          (not endorsed or certified by TMDB) · Streaming availability from{" "}
          <a
            href="https://www.justwatch.com"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            JustWatch
          </a>
        </footer>
      </main>
      <BottomNav />
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}
