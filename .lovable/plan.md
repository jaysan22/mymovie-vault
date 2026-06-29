
## Goal

Add accounts to MovieVault. Guests use the app with data in local storage; signing in syncs their library to their account and merges any existing local titles on first sign-in. No landing page — same app shell, with a Sign in button in the header that opens a modal.

## Auth setup

- Enable Lovable Cloud email/password + Google (managed). Configure via `supabase--configure_social_auth` with `providers: ["google"]`.
- Sign-in UI is a modal (`src/components/auth-dialog.tsx`) opened from a header button — no separate `/auth` route, no landing page.
- Header (`app-shell.tsx`): when signed out → "Sign in" button; when signed in → user email + "Sign out".
- Google sign-in uses `lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin })`. Email/password uses `supabase.auth.signUp` / `signInWithPassword`.

## Data model

Add ownership to `titles`:

- Add nullable `user_id uuid references auth.users(id) on delete cascade`.
- Backfill: existing rows stay `user_id = null` (treated as legacy/public — we'll just leave them; new signed-in users won't see them).
- Rewrite RLS — remove the current public-everything policies:
  - `SELECT/INSERT/UPDATE/DELETE` policies: `auth.uid() = user_id`.
  - Grants: `GRANT ... TO authenticated`, drop `anon` access.
- Trigger `set_user_id_on_insert` to default `NEW.user_id = auth.uid()` when null.

## Guest mode (local storage)

- New `src/lib/titles-store.ts` abstraction with two backends:
  - `remote`: current Supabase calls.
  - `local`: `localStorage` key `mv:titles:v1` storing the full array; same CRUD shape.
- A `useTitlesStore()` hook picks backend based on `useAuth()` state.
- `searchTitlesFn` stays server-side (TMDB/OMDb need keys). `importTitleFn` splits:
  - Signed in → insert into DB as today (with `user_id`).
  - Guest → server returns the enriched metadata only; client writes to local storage.
- All routes (`/`, `/library`, `/browse`, `/title/$id`) consume `useTitlesStore()` instead of querying Supabase directly. Detail route looks up by id in whichever store is active.

## Auto-import on sign-in

- `src/lib/auth-context.tsx`: wraps app, exposes `{ user, signIn, signUp, signInGoogle, signOut }`, subscribes to `onAuthStateChange` per the integration rules (filter to `SIGNED_IN`/`SIGNED_OUT`/`USER_UPDATED`).
- On `SIGNED_IN`, if `localStorage` has guest titles:
  - Call new server fn `bulkImportTitlesFn` (auth-required) that inserts the array with `user_id = auth.uid()`, skipping `(tmdb_id, media_type)` duplicates already in the user's library.
  - On success, clear `mv:titles:v1` and toast "Imported N titles to your account".
- On `SIGNED_OUT`, switch back to local storage (kept across sign-outs; if empty, app is empty as requested).

## Files

New:
- `src/components/auth-dialog.tsx` — modal with Sign in / Create account tabs + Google button.
- `src/lib/auth-context.tsx` — provider + `useAuth` hook + sign-in merge effect.
- `src/lib/titles-store.ts` + `src/hooks/use-titles-store.ts` — local/remote abstraction.
- `src/lib/titles-local.ts` — local-storage CRUD helpers.
- Migration: add `user_id`, default trigger, replace RLS policies, adjust grants.

Edited:
- `src/components/app-shell.tsx` — auth button + user menu.
- `src/routes/__root.tsx` — wrap with `AuthProvider`, add `onAuthStateChange` (single subscriber).
- `src/routes/index.tsx`, `library.tsx`, `browse.tsx`, `title.$id.tsx` — use store hook.
- `src/lib/titles.functions.ts` — add `requireSupabaseAuth` to mutating fns; add `bulkImportTitlesFn`; keep `searchTitlesFn` public; split `importTitleFn` into `fetchTitleMetadataFn` (public) + signed-in insert path.

## Out of scope

- Profiles table (not needed — only `auth.users` + `titles.user_id`).
- Password reset page, email confirmations UI, social providers beyond Google.
- Sharing libraries between users.

## Design

No visual overhaul. Auth modal reuses existing `Dialog`, `Input`, `Button` with charcoal surface + amber accent. Header gets a single ghost button on the right.
