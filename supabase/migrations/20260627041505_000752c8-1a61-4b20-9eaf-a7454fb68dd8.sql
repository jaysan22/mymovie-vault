CREATE OR REPLACE FUNCTION public.set_watched_at_on_rating()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.watched_at IS NULL THEN
    IF (OLD.my_rating IS NULL AND NEW.my_rating IS NOT NULL)
       OR (COALESCE(OLD.status,'') <> 'Watched' AND NEW.status = 'Watched') THEN
      NEW.watched_at = now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_watched_at_on_rating ON public.titles;
CREATE TRIGGER trg_set_watched_at_on_rating
BEFORE UPDATE ON public.titles
FOR EACH ROW
EXECUTE FUNCTION public.set_watched_at_on_rating();