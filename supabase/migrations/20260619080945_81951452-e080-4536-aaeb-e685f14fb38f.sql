
CREATE TABLE public.titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id integer NOT NULL,
  imdb_id text,
  media_type text NOT NULL CHECK (media_type IN ('movie','tv')),
  title text NOT NULL,
  year integer,
  runtime_minutes integer,
  poster_path text,
  backdrop_path text,
  genres text[] NOT NULL DEFAULT '{}',
  director text,
  "cast" text[] NOT NULL DEFAULT '{}',
  synopsis text,
  trailer_key text,
  imdb_rating numeric(3,1),
  rotten_tomatoes integer,
  metacritic integer,
  streaming jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommended_by text,
  priority integer DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'Watchlist' CHECK (status IN ('Watchlist','Watching','Watched','Dropped')),
  notes text,
  watched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tmdb_id, media_type)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.titles TO anon, authenticated;
GRANT ALL ON public.titles TO service_role;

ALTER TABLE public.titles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read" ON public.titles FOR SELECT USING (true);
CREATE POLICY "Public insert" ON public.titles FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update" ON public.titles FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Public delete" ON public.titles FOR DELETE USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_titles_updated_at
  BEFORE UPDATE ON public.titles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX titles_status_idx ON public.titles(status);
CREATE INDEX titles_priority_idx ON public.titles(priority DESC);
