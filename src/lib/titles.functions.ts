import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const searchTitlesFn = createServerFn({ method: "GET" })
  .inputValidator((d: { query: string }) => z.object({ query: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const { searchMulti } = await import("./tmdb.server");
    return searchMulti(data.query);
  });

export const importTitleFn = createServerFn({ method: "POST" })
  .inputValidator((d: { tmdbId: number; mediaType: "movie" | "tv"; recommendedBy?: string; priority?: number; notes?: string }) =>
    z.object({
      tmdbId: z.number(),
      mediaType: z.enum(["movie", "tv"]),
      recommendedBy: z.string().optional(),
      priority: z.number().min(1).max(10).optional(),
      notes: z.string().optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const { fetchTitleDetails } = await import("./tmdb.server");
    const { createClient } = await import("@supabase/supabase-js");
    const details = await fetchTitleDetails(data.tmdbId, data.mediaType);
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: row, error } = await supabase
      .from("titles")
      .upsert(
        {
          ...details,
          recommended_by: data.recommendedBy ?? null,
          priority: data.priority ?? 5,
          notes: data.notes ?? null,
        },
        { onConflict: "tmdb_id,media_type" },
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });
