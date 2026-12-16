import { useCallback } from "react";
import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  readLocal,
  addLocalFromMeta,
  updateLocal,
  deleteLocal,
  findLocal,
} from "@/lib/titles-local";
import { fetchTitleMetadataFn, addTitleFn } from "@/lib/titles.functions";
import { LIST_COLUMNS, type SearchHit, type Title, type TitleListItem } from "@/lib/titles";

// Query keys. The list and each detail row are cached separately.
// ["titles", owner]      -> TitleListItem[]  (owner = user id or "guest")
// ["title", owner, id]   -> Title (full row, detail page only)
const listKey = (owner: string) => ["titles", owner] as const;
const detailKey = (owner: string, id: string) => ["title", owner, id] as const;

function useOwner() {
  const { user, loading } = useAuth();
  return { user, loading, owner: user?.id ?? "guest" };
}

export function useTitlesQuery() {
  const { user, loading, owner } = useOwner();
  return useQuery({
    queryKey: listKey(owner),
    enabled: !loading,
    staleTime: 60_000,
    queryFn: async (): Promise<TitleListItem[]> => {
      if (user) {
        const { data, error } = await supabase
          .from("titles")
          .select(LIST_COLUMNS)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return (data ?? []) as unknown as TitleListItem[];
      }
      return readLocal();
    },
  });
}

// Full row for the detail page. Shows the (lighter) list row immediately while
// the heavy fields (synopsis, trailer, notes…) load.
export function useTitleDetail(id: string) {
  const { user, loading, owner } = useOwner();
  const qc = useQueryClient();
  return useQuery({
    queryKey: detailKey(owner, id),
    enabled: !loading,
    staleTime: 60_000,
    queryFn: async (): Promise<Title | null> => {
      if (user) {
        const { data, error } = await supabase
          .from("titles")
          .select("*")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        return data as Title | null;
      }
      return findLocal(id);
    },
    placeholderData: () =>
      qc.getQueryData<TitleListItem[]>(listKey(owner))?.find((t) => t.id === id) as
        | Title
        | undefined,
  });
}

// ---- cache helpers: change one row instead of refetching everything ----

function patchRowInCache(qc: QueryClient, id: string, patch: Partial<Title>) {
  qc.setQueriesData<TitleListItem[]>({ queryKey: ["titles"] }, (old) =>
    old?.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  );
  qc.setQueriesData<Title | null>({ queryKey: ["title"] }, (old) =>
    old && old.id === id ? { ...old, ...patch } : old,
  );
}

function removeRowFromCache(qc: QueryClient, id: string) {
  qc.setQueriesData<TitleListItem[]>({ queryKey: ["titles"] }, (old) =>
    old?.filter((t) => t.id !== id),
  );
}

function snapshot(qc: QueryClient) {
  return [
    ...qc.getQueriesData({ queryKey: ["titles"] }),
    ...qc.getQueriesData({ queryKey: ["title"] }),
  ];
}

function restore(qc: QueryClient, snap: ReturnType<typeof snapshot>) {
  snap.forEach(([key, data]) => qc.setQueryData(key, data));
}

// Rating something means you've seen it: a rating also marks it Watched
// (unless the same edit sets a status on purpose).
function withRatingRule(patch: Partial<Title>): Partial<Title> {
  return patch.my_rating != null && patch.status === undefined
    ? { ...patch, status: "Watched" }
    : patch;
}

export function useUpdateTitle() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<Title>;
    }): Promise<Title | null> => {
      patch = withRatingRule(patch);
      if (user) {
        // .select() returns the saved row, including server-set fields like watched_at.
        const { data, error } = await supabase
          .from("titles")
          .update(patch)
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return data as Title;
      }
      return updateLocal(id, patch);
    },
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: ["titles"] });
      const snap = snapshot(qc);
      patchRowInCache(qc, id, withRatingRule(patch));
      return { snap };
    },
    onError: (e, _vars, ctx) => {
      console.error(e);
      if (ctx) restore(qc, ctx.snap);
      toast.error("Couldn't save that change");
    },
    onSuccess: (row) => {
      if (row) patchRowInCache(qc, row.id, row);
    },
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
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["titles"] });
      const snap = snapshot(qc);
      removeRowFromCache(qc, id);
      return { snap };
    },
    onError: (e, _id, ctx) => {
      console.error(e);
      if (ctx) restore(qc, ctx.snap);
      toast.error("Couldn't remove that title");
    },
  });
}

function placeholderFromHit(hit: SearchHit, tempId: string): TitleListItem {
  const now = new Date().toISOString();
  return {
    id: tempId,
    user_id: null,
    tmdb_id: hit.tmdb_id,
    media_type: hit.media_type,
    title: hit.title,
    year: hit.year,
    poster_path: hit.poster_path,
    runtime_minutes: null,
    genres: [],
    director: null,
    cast: [],
    imdb_rating: null,
    rotten_tomatoes: null,
    metacritic: null,
    streaming: [],
    recommended_by: null,
    priority: 5,
    status: "Watchlist",
    my_rating: null,
    watched_at: null,
    created_at: now,
    updated_at: now,
    _pending: true,
  };
}

// Quick add: the row shows up instantly, metadata is fetched and saved in the
// background, and a toast offers Undo. Never navigates away.
export function useQuickAdd() {
  const { user, owner } = useOwner();
  const qc = useQueryClient();
  const { mutate: deleteTitle } = useDeleteTitle();

  const add = useCallback(
    // Resolves to the saved row's id (or null if it failed / was undone).
    async (hit: SearchHit): Promise<string | null> => {
      const key = listKey(owner);
      const tempId = `pending:${hit.media_type}:${hit.tmdb_id}`;
      qc.setQueryData<TitleListItem[]>(key, (old = []) => [
        placeholderFromHit(hit, tempId),
        ...old.filter((t) => t.id !== tempId),
      ]);

      let undone = false;
      let savedId: string | null = null;
      const toastId = toast.success(`Added “${hit.title}”`, {
        action: {
          label: "Undo",
          onClick: () => {
            undone = true;
            removeRowFromCache(qc, tempId);
            if (savedId) deleteTitle(savedId);
          },
        },
      });

      try {
        const args = { data: { tmdbId: hit.tmdb_id, mediaType: hit.media_type } };
        const row: Title = user
          ? ((await addTitleFn(args)) as Title)
          : addLocalFromMeta(await fetchTitleMetadataFn(args));
        savedId = row.id;
        if (undone) {
          deleteTitle(row.id);
          return null;
        }
        qc.setQueryData<TitleListItem[]>(key, (old = []) => [
          row,
          ...old.filter((t) => t.id !== tempId && t.id !== row.id),
        ]);
        return row.id;
      } catch (e) {
        console.error(e);
        removeRowFromCache(qc, tempId);
        if (!undone) {
          toast.error(`Couldn't add “${hit.title}”`, {
            id: toastId,
            action: { label: "Retry", onClick: () => void add(hit) },
          });
        }
        return null;
      }
    },
    [owner, user, qc, deleteTitle],
  );

  return add;
}
