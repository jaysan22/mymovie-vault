import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { cleanServices } from "@/lib/tonight";
import type { ServiceId } from "@/lib/services";

// Your preferences: a display name and the streaming services you pay for.
// Signed in: saved on your account (Supabase user metadata, no extra table),
// so they follow you to other devices. Guest: saved on this device.
export type Settings = { displayName: string; services: ServiceId[] };

const KEY = "mv:settings:v1";

function readLocal(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    return { displayName: raw?.displayName ?? "", services: cleanServices(raw?.services) };
  } catch {
    return { displayName: "", services: [] };
  }
}

export function useSettings() {
  const { user } = useAuth();
  const [local, setLocal] = useState<Settings>({ displayName: "", services: [] });
  useEffect(() => setLocal(readLocal()), []);

  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const settings: Settings = user
    ? {
        displayName: String(meta.display_name ?? meta.full_name ?? meta.name ?? "").trim(),
        services: cleanServices(meta.services),
      }
    : local;

  const save = useCallback(
    async (patch: Partial<Settings>): Promise<{ error?: string }> => {
      if (user) {
        const data: Record<string, unknown> = {};
        if (patch.displayName !== undefined) data.display_name = patch.displayName.trim();
        if (patch.services !== undefined) data.services = patch.services;
        const { error } = await supabase.auth.updateUser({ data });
        return error ? { error: error.message } : {};
      }
      const next = { ...readLocal(), ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* private mode */
      }
      setLocal(next);
      return {};
    },
    [user],
  );

  return { ...settings, save };
}
