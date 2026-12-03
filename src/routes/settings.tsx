import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, KeyRound, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { AuthDialog } from "@/components/auth-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { clearLocal } from "@/lib/titles-local";
import { deleteAccountFn } from "@/lib/titles.functions";
import { SERVICES, type ServiceId } from "@/lib/services";
import { useSettings } from "@/hooks/use-settings";
import { useTitlesQuery } from "@/hooks/use-titles-store";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — MovieVault" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, loading } = useAuth();
  return (
    <AppShell>
      <div className="mx-auto max-w-xl space-y-8 px-4 py-6 md:py-10">
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <ProfileSection />
        <ServicesSection />
        <StatsSection />
        {loading ? null : user ? <AccountSection /> : <GuestSection />}
      </div>
    </AppShell>
  );
}

// ---------- Profile ----------

function ProfileSection() {
  const { displayName, save } = useSettings();
  const [name, setName] = useState(displayName);
  useEffect(() => setName(displayName), [displayName]);
  const dirty = name.trim() !== displayName;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await save({ displayName: name });
    if (error) toast.error(error);
    else toast.success("Name saved");
  }

  return (
    <Section title="Profile" note="Shown to friends in Party Swipe.">
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          placeholder="Your name"
          autoComplete="nickname"
          aria-label="Your name"
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 focus:border-primary/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!dirty}
          className="h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40"
        >
          Save
        </button>
      </form>
    </Section>
  );
}

// ---------- Streaming services ----------

function ServicesSection() {
  const { services, save } = useSettings();
  const [picked, setPicked] = useState<ServiceId[]>(services);
  useEffect(() => setPicked(services), [services.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(id: ServiceId) {
    const next = picked.includes(id) ? picked.filter((s) => s !== id) : [...picked, id];
    setPicked(next);
    const { error } = await save({ services: next });
    if (error) toast.error(error);
  }

  return (
    <Section
      title="My streaming services"
      note="Used to put what you can watch first and to open the right app. You'll still see everything."
    >
      <div className="flex flex-wrap gap-2">
        {SERVICES.map((s) => {
          const on = picked.includes(s.id);
          return (
            <button
              key={s.id}
              onClick={() => void toggle(s.id)}
              aria-pressed={on}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs transition-colors",
                on
                  ? "border-primary/50 bg-primary/12 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {on && <Check className="h-3.5 w-3.5" />}
              {s.name}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

// ---------- Stats ----------

function StatsSection() {
  const { data: titles = [] } = useTitlesQuery();
  const year = new Date().getFullYear();

  const s = useMemo(() => {
    const watched = titles.filter((t) => t.status === "Watched");
    const when = (t: (typeof titles)[number]) => new Date(t.watched_at ?? t.updated_at);
    const thisYear = watched.filter((t) => when(t).getFullYear() === year);
    const movieMinutes = watched
      .filter((t) => t.media_type === "movie")
      .reduce((n, t) => n + (t.runtime_minutes ?? 0), 0);
    const rated = titles.filter((t) => t.my_rating != null);
    const avgRating = rated.length
      ? (rated.reduce((n, t) => n + (t.my_rating ?? 0), 0) / rated.length).toFixed(1)
      : "—";
    const genreCounts = new Map<string, number>();
    watched.forEach((t) =>
      t.genres?.forEach((g) => genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1)),
    );
    const genres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const months = Array.from({ length: 12 }, (_, m) => ({
      label: new Date(year, m, 1).toLocaleString(undefined, { month: "short" }),
      n: thisYear.filter((t) => when(t).getMonth() === m).length,
    }));
    return {
      total: titles.length,
      toWatch: titles.filter((t) => t.status === "Watchlist").length,
      watched: watched.length,
      thisYear: thisYear.length,
      hours: Math.round(movieMinutes / 60),
      avgRating,
      genres,
      months,
    };
  }, [titles, year]);

  const maxGenre = Math.max(1, ...s.genres.map(([, n]) => n));
  const maxMonth = Math.max(1, ...s.months.map((m) => m.n));

  return (
    <Section title="Your stats">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="In vault" value={s.total} />
        <Stat label="To watch" value={s.toWatch} />
        <Stat label="Watched" value={s.watched} />
        <Stat label={`Watched ${year}`} value={s.thisYear} />
        <Stat label="Movie hours" value={s.hours} />
        <Stat label="Avg rating" value={s.avgRating} />
      </div>

      {s.watched > 0 && (
        <div className="grid gap-6 pt-2 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-xs text-muted-foreground">Top genres watched</h3>
            <ul className="space-y-1.5">
              {s.genres.map(([g, n]) => (
                <li key={g} className="grid grid-cols-[88px_1fr_24px] items-center gap-2 text-xs">
                  <span className="truncate">{g}</span>
                  <span
                    className="h-2 rounded-r-[4px] bg-primary/80"
                    style={{ width: `${(n / maxGenre) * 100}%` }}
                    title={`${g}: ${n}`}
                  />
                  <span className="text-right mono text-muted-foreground">{n}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs text-muted-foreground">Watched per month, {year}</h3>
            <div
              className="flex h-24 items-end gap-[2px] border-b border-border"
              role="img"
              aria-label={`Titles watched per month in ${year}`}
            >
              {s.months.map((m) => (
                <div
                  key={m.label}
                  className="group relative flex h-full flex-1 items-end"
                  title={`${m.label}: ${m.n}`}
                >
                  <div
                    className="w-full rounded-t-[4px] bg-primary/80 transition-colors group-hover:bg-primary"
                    style={{ height: m.n ? `${(m.n / maxMonth) * 100}%` : 0 }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-[2px] text-[9px] text-muted-foreground">
              {s.months.map((m) => (
                <span key={m.label} className="flex-1 text-center">
                  {m.label[0]}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface/60 p-3">
      <div className="text-lg font-semibold mono">{value}</div>
      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

// ---------- Account (signed in) ----------

function AccountSection() {
  const { user, setPassword, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const viaGoogle = (user?.app_metadata?.providers as string[] | undefined)?.includes("google");

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (pw.length < 8) return setErr("Use at least 8 characters.");
    if (pw !== confirm) return setErr("The passwords don't match.");
    setBusy(true);
    const { error } = await setPassword(pw);
    setBusy(false);
    if (error) {
      // Supabase can ask for a recent sign-in before changing a password.
      setErr(
        /reauth|recent/i.test(error) ? "For safety, sign out and in again, then retry." : error,
      );
      return;
    }
    setPw("");
    setConfirm("");
    toast.success("Password saved", {
      description: `You can now sign in with ${user?.email} and this password.`,
    });
  }

  async function deleteAccount() {
    setDeleting(true);
    try {
      await deleteAccountFn();
      await signOut();
      qc.clear();
      toast.success("Your account and vault were deleted.");
      navigate({ to: "/" });
    } catch (e) {
      toast.error("Couldn't delete your account", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <Section title="Account" note={user?.email ?? undefined}>
      <form onSubmit={submitPassword} className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <KeyRound className="h-4 w-4 text-muted-foreground" />
          {viaGoogle ? "Add a password" : "Change password"}
        </div>
        {viaGoogle && (
          <p className="text-xs text-muted-foreground">
            You signed in with Google. A password lets you also sign in with your email.
          </p>
        )}
        <input type="email" value={user?.email ?? ""} autoComplete="username" readOnly hidden />
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="password"
            placeholder="New password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete="new-password"
            className="h-11 rounded-lg border border-border bg-background px-3 focus:border-primary/60 focus:outline-none"
          />
          <input
            type="password"
            placeholder="Repeat password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className="h-11 rounded-lg border border-border bg-background px-3 focus:border-primary/60 focus:outline-none"
          />
        </div>
        {err && <div className="text-xs text-destructive">{err}</div>}
        <button
          type="submit"
          disabled={busy || !pw}
          className="h-10 rounded-lg border border-border px-4 text-sm hover:bg-surface-hover disabled:opacity-40"
        >
          {busy ? "Saving…" : "Save password"}
        </button>
      </form>

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <button
          onClick={() => void signOut().then(() => navigate({ to: "/" }))}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm hover:bg-surface-hover"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
        <button
          onClick={() => setDeleteOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" /> Delete account
        </button>
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="bg-surface border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes your account and every title in your vault. It can&apos;t be
              undone. Type DELETE to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label="Type DELETE to confirm"
            className="h-11 rounded-lg border border-border bg-background px-3 mono focus:outline-none"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={typed !== "DELETE" || deleting}
              onClick={(e) => {
                e.preventDefault();
                void deleteAccount();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting…" : "Delete forever"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

// ---------- Guest ----------

function GuestSection() {
  const [authOpen, setAuthOpen] = useState(false);
  const qc = useQueryClient();
  return (
    <Section
      title="Account"
      note="You're using MovieVault without an account. Your vault lives on this device only."
    >
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setAuthOpen(true)}
          className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Sign in to sync
        </button>
        <button
          onClick={() => {
            if (!confirm("Remove every title saved on this device?")) return;
            clearLocal();
            void qc.invalidateQueries({ queryKey: ["titles"] });
            toast.success("This device's vault was cleared.");
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" /> Clear this device
        </button>
      </div>
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </Section>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{title}</h2>
        {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}
