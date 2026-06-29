
ALTER TABLE public.titles ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS titles_user_id_idx ON public.titles(user_id);

-- Replace unique constraint so the same title can exist for different users
ALTER TABLE public.titles DROP CONSTRAINT IF EXISTS titles_tmdb_id_media_type_key;
ALTER TABLE public.titles ADD CONSTRAINT titles_user_tmdb_media_key UNIQUE (user_id, tmdb_id, media_type);

-- Default user_id to the signed-in user on insert
CREATE OR REPLACE FUNCTION public.set_user_id_on_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    NEW.user_id := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_user_id_on_insert ON public.titles;
CREATE TRIGGER trg_set_user_id_on_insert
BEFORE INSERT ON public.titles
FOR EACH ROW EXECUTE FUNCTION public.set_user_id_on_insert();

-- Replace permissive public policies with per-user policies
DROP POLICY IF EXISTS "Public read" ON public.titles;
DROP POLICY IF EXISTS "Public insert" ON public.titles;
DROP POLICY IF EXISTS "Public update" ON public.titles;
DROP POLICY IF EXISTS "Public delete" ON public.titles;

CREATE POLICY "Owner read" ON public.titles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owner insert" ON public.titles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner update" ON public.titles
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner delete" ON public.titles
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Tighten grants: only authenticated users + service role
REVOKE ALL ON public.titles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.titles TO authenticated;
GRANT ALL ON public.titles TO service_role;
