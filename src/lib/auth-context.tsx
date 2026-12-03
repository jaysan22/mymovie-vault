import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { readLocal, clearLocal } from "@/lib/titles-local";
import { bulkInsertTitlesFn } from "@/lib/titles.functions";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signInEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signUpEmail: (email: string, password: string) => Promise<{ error?: string; needsConfirm?: boolean }>;
  signInGoogle: () => Promise<{ error?: string }>;
  setPassword: (password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();
  const mergedRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSession(sess);

      if (event === "SIGNED_IN" && sess?.user && mergedRef.current !== sess.user.id) {
        mergedRef.current = sess.user.id;
        // Defer to allow bearer middleware to pick up the new session
        setTimeout(() => mergeLocalIntoAccount(qc), 0);
      }
      if (event === "SIGNED_OUT") {
        mergedRef.current = null;
      }
      qc.invalidateQueries({ queryKey: ["titles"] });
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [qc]);

  const value: AuthCtx = {
    user: session?.user ?? null,
    session,
    loading,
    async signInEmail(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? { error: error.message } : {};
    },
    async signUpEmail(email, password) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) return { error: error.message };
      // If no session returned, confirmation is required
      return { needsConfirm: !data.session };
    },
    async signInGoogle() {
      const res = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
      if (res.error) return { error: res.error instanceof Error ? res.error.message : String(res.error) };
      return {};
    },
    // Lets a Google user add a password, so they can also sign in with email + password.
    async setPassword(password) {
      const { error } = await supabase.auth.updateUser({ password });
      return error ? { error: error.message } : {};
    },
    async signOut() {
      await qc.cancelQueries();
      qc.clear();
      await supabase.auth.signOut();
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

async function mergeLocalIntoAccount(qc: ReturnType<typeof useQueryClient>) {
  try {
    const local = readLocal();
    if (!local.length) return;
    const res = await bulkInsertTitlesFn({ data: { rows: local } });
    clearLocal();
    qc.invalidateQueries({ queryKey: ["titles"] });
    if (res?.inserted) {
      toast.success(`Imported ${res.inserted} title${res.inserted === 1 ? "" : "s"} into your account`);
    }
  } catch (e) {
    console.error("bulk import failed", e);
    toast.error("Could not import your local titles. They are still saved locally.");
  }
}
