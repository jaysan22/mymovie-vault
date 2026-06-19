
# MovieVault — V1 Plan

A single-user, dark, spreadsheet-style watchlist for movies and shows. No login. Data auto-imported from TMDB (posters, genres, cast, runtime, streaming, IMDb rating) and OMDb (Rotten Tomatoes, Metacritic). You add only the personal fields: who recommended it, priority 1–10, status, notes.

## Scope (V1 only)

In:
- Library table with sort + filter
- Add movie/show via search → auto-import metadata
- Detail page with poster, synopsis, ratings, cast, your data
- Stats cards on dashboard
- Mobile responsive

Out (deferred to V2/V3):
- AI taste engine, Movie Night picker, Tinder swipe, AI chat, multi-user/login.

## Screens

1. **Dashboard (`/`)**
   - Search bar (queries TMDB live, results dropdown → click adds to library)
   - Quick actions: Add Movie, Add Show
   - Stats cards: Movies to Watch, Shows to Watch, Watched This Year, Avg Personal Rating, Top Genre
   - Recently added strip

2. **Library (`/library`)** — the heart
   - Dense dark-grey table (Notion/Airtable feel, not Netflix)
   - Columns: Poster (sm), Title, Type, Genre, Year, Runtime, IMDb, RT, Metacritic, Streaming (logos), Recommended By, Priority, Status
   - Click any column header to sort
   - Filter chips bar: Movies | Shows | Netflix | Disney+ | Prime | Apple TV+ | Sci-Fi | Action | Comedy | Family | Under 2h | by recommender
   - Status quick-toggle inline (Watchlist / Watching / Watched / Dropped)
   - Priority inline editable (1–10)

3. **Detail (`/title/$id`)**
   - Poster, title, year, runtime, genres, trailer (YouTube embed from TMDB videos)
   - Synopsis
   - Ratings row: IMDb, Rotten Tomatoes, Metacritic
   - Director, top cast
   - Streaming availability (JustWatch via TMDB `/watch/providers`, region = your country)
   - Your data panel: Recommended By, Priority (1–10 slider), Status, Notes
   - Delete button

4. **Add flow** — modal from search result
   - Auto-fills everything from TMDB + OMDb
   - You only fill: Recommended By, Priority, Notes
   - Save

## Data model (Lovable Cloud)

Single table `titles` (no auth — single user):
- `id` uuid pk
- `tmdb_id` int, `imdb_id` text, `media_type` text ('movie'|'tv')
- `title`, `year`, `runtime_minutes`, `poster_path`, `backdrop_path`
- `genres` text[], `director`, `cast` text[]
- `synopsis`, `trailer_key` text
- `imdb_rating` numeric, `rotten_tomatoes` int, `metacritic` int
- `streaming` jsonb (array of `{provider, logo}`)
- `recommended_by` text, `priority` int (1–10), `status` text default 'Watchlist', `notes` text
- `created_at`, `updated_at`
- Public-read/write policies (single-user app, no auth). GRANTs to anon + authenticated.

## Backend (TanStack server functions)

- `searchTitles(query)` → TMDB multi-search; returns lightweight list for the search dropdown
- `importTitle(tmdbId, mediaType)` → fetches TMDB details + credits + videos + watch/providers, then OMDb by IMDb id for RT/Metacritic; inserts into `titles`; returns row
- `updateTitle(id, patch)` → personal fields only
- `deleteTitle(id)`
- All read via Supabase client directly with publishable key (single-user, public RLS)

## Secrets needed

- `TMDB_API_KEY` (free, https://www.themoviedb.org/settings/api)
- `OMDB_API_KEY` (free, https://www.omdbapi.com/apikey.aspx — 1000/day)

I'll prompt you to add both after you approve the plan.

## Design direction

- Background `#0E0E10`, surface `#17171A`, row hover `#1F1F23`, border `#26262B`
- Text primary `#EDEDEF`, muted `#8A8A93`
- Accent: a single warm amber `#E4B062` for priority/CTA (not generic purple/indigo)
- Font: Inter for body, JetBrains Mono for numeric columns (ratings, runtime, year) — reinforces the spreadsheet feel
- Tight row height (~44px), small posters (32×48), zebra off, hairline borders only
- Status pills: subtle filled chips, not bright
- No gradients, no glow, no rounded-3xl cards

## Tech notes

- Stack: existing TanStack Start + Lovable Cloud (Supabase under the hood)
- TanStack Query for table data; URL search params for sort/filter state so views are shareable/bookmarkable
- Server functions call TMDB/OMDb (keys never reach client)
- Streaming region defaults to `US`; easy to change later

## Out of scope (will not build now)

Login, AI chat, Movie Night picker, Tinder swipe, taste profile, group matching. Schema and routes will be structured so V2 can layer on without rewrites.
