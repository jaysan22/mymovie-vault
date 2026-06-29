import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const searchTitlesFn = createServerFn({ method: "GET" })
  .inputValidator((d: { query: string }) => z.object({ query: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const { searchMulti } = await import("./tmdb.server");
    return searchMulti(data.query);
  });

// Public: fetch enriched metadata for a TMDB title. Used by both guest and
// signed-in flows. Does NOT touch the database.
export const fetchTitleMetadataFn = createServerFn({ method: "POST" })
  .inputValidator((d: { tmdbId: number; mediaType: "movie" | "tv" }) =>
    z.object({
      tmdbId: z.number(),
      mediaType: z.enum(["movie", "tv"]),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const { fetchTitleDetails } = await import("./tmdb.server");
    return fetchTitleDetails(data.tmdbId, data.mediaType);
  });

// Auth-required: insert a single enriched row for the signed-in user.
export const insertTitleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { meta: any; recommendedBy?: string; priority?: number; notes?: string }) =>
    z.object({
      meta: z.any(),
      recommendedBy: z.string().optional(),
      priority: z.number().min(1).max(10).optional(),
      notes: z.string().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = {
      ...data.meta,
      user_id: context.userId,
      recommended_by: data.recommendedBy ?? null,
      priority: data.priority ?? 5,
      notes: data.notes ?? null,
    };
    const { data: inserted, error } = await context.supabase
      .from("titles")
      .upsert(row, { onConflict: "user_id,tmdb_id,media_type" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return inserted;
  });

// Auth-required: bulk import guest local titles into the signed-in account.
// Skips rows already in the user's library by (tmdb_id, media_type).
export const bulkInsertTitlesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { rows: any[] }) => z.object({ rows: z.array(z.any()) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!data.rows.length) return { inserted: 0 };
    const cleaned = data.rows.map((r: any) => {
      // Strip local-only / server-managed fields
      const { id: _id, user_id: _u, created_at: _c, updated_at: _up, ...rest } = r;
      return { ...rest, user_id: context.userId };
    });
    const { data: inserted, error } = await context.supabase
      .from("titles")
      .upsert(cleaned, { onConflict: "user_id,tmdb_id,media_type", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(error.message);
    return { inserted: inserted?.length ?? 0 };
  });
