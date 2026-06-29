import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  readLocal,
  addLocalFromMeta,
  updateLocal,
  deleteLocal,
  findLocal,
} from "@/lib/titles-local";
import {
  fetchTitleMetadataFn,
  insertTitleFn,
} from "@/lib/titles.functions";
import type { Title } from "@/lib/titles";

export function useTitlesQuery() {
  const { user, loading } = useAuth();
  return useQuery({
    queryKey: ["titles", user?.id ?? "guest"],
    enabled: !loading,
    queryFn: async (): Promise<Title[]> => {
      if (user) {
        const { data, error } = await supabase
          .from("titles")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        return (data ?? []) as Title[];
      }
      return readLocal();
    },
  });
}

export function useTitleById(id: string) {
  const { data: all = [], isLoading } = useTitlesQuery();
  const { user } = useAuth();
  // For guests, also fall back to direct local lookup (e.g. fresh tab on detail URL)
  const found = all.find((t) => t.id === id) ?? (user ? null : findLocal(id));
  return { title: found, isLoading };
}

export function useUpdateTitle() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Title> }) => {
      if (user) {
        const { error } = await supabase.from("titles").update(patch).eq("id", id);
        if (error) throw error;
      } else {
        updateLocal(id, patch);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["titles"] }),
  });
}

export function useDeleteTitle() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (user) {
        const { error } = await supabase.from("titles").delete().eq("id", id);
        if (error) throw error;
      } else {
        deleteLocal(id);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["titles"] }),
  });
}

export function useAddTitleFromHit() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ tmdbId, mediaType }: { tmdbId: number; mediaType: "movie" | "tv" }) => {
      const meta = await fetchTitleMetadataFn({ data: { tmdbId, mediaType } });
      if (user) {
        const row = await insertTitleFn({ data: { meta } });
        return row as Title;
      }
      return addLocalFromMeta(meta);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["titles"] }),
  });
}
