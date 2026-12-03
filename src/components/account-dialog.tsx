import { useState } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

// Account menu: shows who you are, lets you set a password (handy if you
// signed up with Google and want to sign in with email on another device).
export function AccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { user, setPassword, signOut } = useAuth();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const viaGoogle = (user?.app_metadata?.providers as string[] | undefined)?.includes("google");

  async function submit(e: React.FormEvent) {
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
        /reauth|recent/i.test(error)
          ? "For safety, sign out and sign in again, then set your password."
          : error,
      );
      return;
    }
    setPw("");
    setConfirm("");
    toast.success("Password saved", {
      description: `You can now sign in with ${user?.email} and this password.`,
    });
    onOpenChange(false);
  }

  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-surface border-border max-w-sm">
        <DialogHeader>
          <DialogTitle>Your account</DialogTitle>
          <DialogDescription className="text-xs mono break-all">{user.email}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <KeyRound className="w-4 h-4 text-primary" /> Set a password
          </div>
          <p className="text-xs text-muted-foreground">
            {viaGoogle
              ? "You signed in with Google. Add a password to also sign in with your email on other devices, like your phone."
              : "Change the password you use to sign in."}
          </p>
          {/* Hidden username field helps password managers save the right login. */}
          <input type="email" value={user.email ?? ""} autoComplete="username" readOnly hidden />
          <Input
            type="password"
            placeholder="New password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
            className="bg-background border-border"
          />
          <Input
            type="password"
            placeholder="Repeat password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            autoComplete="new-password"
            className="bg-background border-border"
          />
          {err && <div className="text-xs text-destructive">{err}</div>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Saving…" : "Save password"}
          </Button>
        </form>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            onOpenChange(false);
            void signOut();
          }}
          className="w-full bg-background border-border hover:bg-surface-hover"
        >
          <LogOut className="w-4 h-4" /> Sign out
        </Button>
      </DialogContent>
    </Dialog>
  );
}
