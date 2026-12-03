import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const searchTitlesFn = createServerFn({ method: "GET" })
  .validator((d: { query: string }) => z.object({ query: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const { searchMulti } = await import("./tmdb.server");
    return searchMulti(data.query);
  });

// Public: fetch enriched metadata for a TMDB title. Used by both guest and
// signed-in flows. Does NOT touch the database.
export const fetchTitleMetadataFn = createServerFn({ method: "POST" })
  .validator((d: { tmdbId: number; mediaType: "movie" | "tv" }) =>
    z
      .object({
        tmdbId: z.number(),
        mediaType: z.enum(["movie", "tv"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { fetchTitleDetails } = await import("./tmdb.server");
    return fetchTitleDetails(data.tmdbId, data.mediaType);
  });

// Public: TMDB-only details for the preview sheet (tap a poster before adding).
// GET so the browser and TanStack Query can cache it.
export const previewTitleFn = createServerFn({ method: "GET" })
  .validator((d: { tmdbId: number; mediaType: "movie" | "tv" }) =>
    z.object({ tmdbId: z.number(), mediaType: z.enum(["movie", "tv"]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { fetchTitleDetails } = await import("./tmdb.server");
    return fetchTitleDetails(data.tmdbId, data.mediaType, { omdb: false });
  });

// Auth-required: fetch TMDB/OMDb metadata AND save it for the signed-in user in
// one call (one round trip from the phone instead of two).
// If the title is already in the library, only the metadata columns are
// refreshed; the user's own fields (priority, status, notes…) are left alone.
export const addTitleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { tmdbId: number; mediaType: "movie" | "tv" }) =>
    z
      .object({
        tmdbId: z.number(),
        mediaType: z.enum(["movie", "tv"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { fetchTitleDetails } = await import("./tmdb.server");
    const meta = await fetchTitleDetails(data.tmdbId, data.mediaType);
    const { data: inserted, error } = await context.supabase
      .from("titles")
      .upsert({ ...meta, user_id: context.userId }, { onConflict: "user_id,tmdb_id,media_type" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return inserted;
  });

// Auth-required: bulk import guest local titles into the signed-in account.
// Skips rows already in the user's library by (tmdb_id, media_type).
export const bulkInsertTitlesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { rows: any[] }) => z.object({ rows: z.array(z.any()) }).parse(d))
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

// Public: "Suggested for you" — TMDB recommendations based on a few of the
// user's titles. The client hides ones already in the library.
export const suggestFn = createServerFn({ method: "POST" })
  .validator((d: { seeds: { tmdbId: number; mediaType: "movie" | "tv" }[] }) =>
    z
      .object({
        seeds: z.array(z.object({ tmdbId: z.number(), mediaType: z.enum(["movie", "tv"]) })).max(6),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { recommendationsFor } = await import("./tmdb.server");
    return recommendationsFor(data.seeds);
  });

// Public: trending movies & shows this week (used when a library is empty).
export const trendingFn = createServerFn({ method: "GET" }).handler(async () => {
  const { trendingThisWeek } = await import("./tmdb.server");
  return trendingThisWeek();
});

// Auth-required: permanently delete the signed-in user's account.
// 1) Their titles are deleted with their own permissions (RLS).
// 2) The login itself can only be removed with the admin key, which lives on
//    the server only (Lovable Cloud secret SUPABASE_SERVICE_ROLE_KEY).
export const deleteAccountFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.from("titles").delete().eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (delErr) throw new Error(delErr.message);
    return { ok: true };
  });
