// Server-only helpers for TMDB + OMDb. Filename ends in .server.ts so it
// cannot be imported from client code.

const TMDB = "https://api.themoviedb.org/3";
const OMDB = "https://www.omdbapi.com";
const REGION = "US";

function tmdbKey() {
  const k = process.env.TMDB_API_KEY;
  if (!k) throw new Error("TMDB_API_KEY is not configured");
  return k;
}
function omdbKey() {
  return process.env.OMDB_API_KEY || "";
}

async function tmdb(path: string, params: Record<string, string> = {}) {
  const url = new URL(TMDB + path);
  url.searchParams.set("api_key", tmdbKey());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url.toString());
  if (!r.ok) throw new Error(`TMDB ${path} ${r.status}`);
  return r.json();
}

export type SearchHit = {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  poster_path: string | null;
};

export async function searchMulti(query: string): Promise<SearchHit[]> {
  if (!query.trim()) return [];
  const data = await tmdb("/search/multi", { query, include_adult: "false" });
  return (data.results || [])
    .filter((r: any) => r.media_type === "movie" || r.media_type === "tv")
    .slice(0, 12)
    .map((r: any) => ({
      tmdb_id: r.id,
      media_type: r.media_type,
      title: r.title || r.name,
      year: parseInt((r.release_date || r.first_air_date || "").slice(0, 4)) || null,
      poster_path: r.poster_path,
    }));
}

export type TitleImport = {
  tmdb_id: number;
  imdb_id: string | null;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  runtime_minutes: number | null;
  poster_path: string | null;
  backdrop_path: string | null;
  genres: string[];
  director: string | null;
  cast: string[];
  synopsis: string | null;
  trailer_key: string | null;
  imdb_rating: number | null;
  rotten_tomatoes: number | null;
  metacritic: number | null;
  streaming: { provider: string; logo: string }[];
};

export async function fetchTitleDetails(
  tmdbId: number,
  mediaType: "movie" | "tv",
): Promise<TitleImport> {
  const d = await tmdb(`/${mediaType}/${tmdbId}`, {
    append_to_response: "credits,videos,watch/providers,external_ids",
  });

  const title = d.title || d.name;
  const date = d.release_date || d.first_air_date || "";
  const year = parseInt(date.slice(0, 4)) || null;
  const runtime =
    mediaType === "movie"
      ? d.runtime || null
      : d.episode_run_time?.[0] || null;
  const director =
    mediaType === "movie"
      ? d.credits?.crew?.find((c: any) => c.job === "Director")?.name || null
      : d.created_by?.[0]?.name || null;
  const cast = (d.credits?.cast || []).slice(0, 8).map((c: any) => c.name);
  const trailer =
    (d.videos?.results || []).find(
      (v: any) => v.site === "YouTube" && v.type === "Trailer",
    )?.key ||
    (d.videos?.results || []).find((v: any) => v.site === "YouTube")?.key ||
    null;

  const providers = d["watch/providers"]?.results?.[REGION];
  const streaming = (providers?.flatrate || []).map((p: any) => ({
    provider: p.provider_name,
    logo: `https://image.tmdb.org/t/p/w92${p.logo_path}`,
  }));

  const imdbId =
    d.imdb_id || d.external_ids?.imdb_id || null;

  // OMDb for RT + Metacritic
  let rt: number | null = null;
  let mc: number | null = null;
  let imdbRating: number | null = d.vote_average ? Number(d.vote_average.toFixed(1)) : null;
  const ok = omdbKey();
  if (ok && imdbId) {
    try {
      const r = await fetch(`${OMDB}/?i=${imdbId}&apikey=${ok}`);
      if (r.ok) {
        const o = await r.json();
        const rtStr = (o.Ratings || []).find((x: any) => x.Source === "Rotten Tomatoes")?.Value;
        if (rtStr) rt = parseInt(rtStr) || null;
        if (o.Metascore && o.Metascore !== "N/A") mc = parseInt(o.Metascore) || null;
        if (o.imdbRating && o.imdbRating !== "N/A") imdbRating = parseFloat(o.imdbRating);
      }
    } catch {}
  }

  return {
    tmdb_id: tmdbId,
    imdb_id: imdbId,
    media_type: mediaType,
    title,
    year,
    runtime_minutes: runtime,
    poster_path: d.poster_path || null,
    backdrop_path: d.backdrop_path || null,
    genres: (d.genres || []).map((g: any) => g.name),
    director,
    cast,
    synopsis: d.overview || null,
    trailer_key: trailer,
    imdb_rating: imdbRating,
    rotten_tomatoes: rt,
    metacritic: mc,
    streaming,
  };
}
