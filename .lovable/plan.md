## Three additions to MovieVault

### 1. Auto watch date on rating

- Add a `watched_at` auto-update: when `my_rating` goes from null → a value (or status changes to "Watched"), set `watched_at = now()` if it's currently null. Implemented as a Postgres trigger on `titles` so it works no matter where the update comes from.
- Surface `watched_at` in the title detail "Your tracking" panel as a small read-only line ("Watched on Jun 12, 2026") with a tiny "clear" button, and add a `Watched` column option to the library table sort keys (no new visible column needed unless you want one — let me know).

### 2. Browse page (Netflix-style by genre)

New route `/browse` added to the top nav next to Library.

Layout:
```text
[ Continue / Watchlist ]  ── horizontal row of poster cards
[ Drama ]                 ── horizontal row
[ Sci-Fi ]                ── horizontal row
[ Comedy ]                ── …
```

- One horizontal scrollable row per genre, built from the genres already on your titles (no hardcoded list — derived from data).
- Poster-only cards (fixed size, same 2:3 ratio as the table thumb but larger), title + year on hover, click → existing detail page.
- Uses the existing embla `Carousel` component already in the project, with prev/next arrows on hover and snap scrolling. Dark surface, no gradients or oversized hero — stays consistent with the current charcoal/amber theme.
- Extra top row "Your Watchlist" pinned first, showing titles with `status = 'Watchlist'` sorted by priority desc.
- Empty genres are hidden.

### 3. "You may also like" on detail page

At the bottom of `/title/$id`, a single horizontal row of up to 12 suggestions.

Scoring (all done in-memory from your own library — no extra TMDB calls in V1):
- +3 per shared genre
- +2 if same director
- +1 per shared cast member (capped at 3)
- +1 if same media_type
- Exclude the current title and anything with `status = 'Watched'` or `'Dropped'`
- Sort by score desc, tiebreak by IMDb rating

Rendered as the same poster card used on the browse page. If fewer than 3 matches exist, the section is hidden (avoids a lonely-looking row early on).

### Technical notes

- Migration: trigger `set_watched_at_on_rating` on `titles` BEFORE UPDATE — sets `NEW.watched_at = now()` when `OLD.my_rating IS NULL AND NEW.my_rating IS NOT NULL` and `NEW.watched_at IS NULL`; also when status transitions to `Watched`.
- New files: `src/routes/browse.tsx`, `src/components/poster-card.tsx`, `src/components/title-carousel.tsx`, `src/components/similar-titles.tsx`.
- Edits: `app-shell.tsx` (add Browse nav), `title.$id.tsx` (mount SimilarTitles + show watched_at), `library-table.tsx` (add watched sort key).
- No new API keys, no TMDB recommendations endpoint — keeps it offline-friendly and instant.
