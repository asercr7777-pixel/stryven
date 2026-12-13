-- Restore resilient signup username assignment without replaying older
-- progression migrations. The current user_state/leaderboard RPCs stay intact.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_name text;
  v_base text;
  v_candidate text;
  v_suffix text;
  v_attempt int;
BEGIN
  v_raw_name := pg_catalog.btrim(pg_catalog.regexp_replace(
    COALESCE(NEW.raw_user_meta_data->>'username', NEW.raw_user_meta_data->>'name', ''),
    '\s+',
    ' ',
    'g'
  ));
  IF v_raw_name IS NULL OR v_raw_name = '' OR pg_catalog.char_length(v_raw_name) < 3 THEN
    v_raw_name := 'Hunter';
  END IF;
  v_base := pg_catalog.left(v_raw_name, 20);

  FOR v_attempt IN 0..8 LOOP
    IF v_attempt = 0 THEN
      v_candidate := v_base;
    ELSIF v_attempt = 1 THEN
      v_suffix := '-' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 6);
      v_candidate := pg_catalog.left(v_base, 20 - pg_catalog.length(v_suffix)) || v_suffix;
    ELSE
      v_suffix := '-' || v_attempt::text || pg_catalog.substr(pg_catalog.md5(NEW.id::text || ':' || v_attempt::text), 1, 5);
      v_candidate := pg_catalog.left(v_base, 20 - pg_catalog.length(v_suffix)) || v_suffix;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.profiles AS p
      WHERE pg_catalog.lower(p.username) = pg_catalog.lower(v_candidate)
    ) THEN
      CONTINUE;
    END IF;

    BEGIN
      INSERT INTO public.profiles (id, username)
      VALUES (NEW.id, v_candidate)
      ON CONFLICT (id) DO NOTHING;
      RETURN NEW;
    EXCEPTION
      WHEN unique_violation THEN
        CONTINUE;
    END;
  END LOOP;

  -- Deterministic last-resort unique codename so signup never aborts
  v_candidate := 'H-' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 18);
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, v_candidate)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Add the integrity checks missing from this remote project's older leaderboard
-- schema. NOT VALID avoids a table scan but enforces each future insert/update.
DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='leaderboard_xp_non_negative' AND conrelid='public.leaderboard'::regclass) THEN
    ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_xp_non_negative CHECK (xp >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='leaderboard_weekly_xp_non_negative' AND conrelid='public.leaderboard'::regclass) THEN
    ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_weekly_xp_non_negative CHECK (weekly_xp >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='leaderboard_streak_non_negative' AND conrelid='public.leaderboard'::regclass) THEN
    ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_streak_non_negative CHECK (streak >= 0 AND best_streak >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='leaderboard_level_positive' AND conrelid='public.leaderboard'::regclass) THEN
    ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_level_positive CHECK (level >= 1) NOT VALID;
  END IF;
END
$constraints$;

CREATE INDEX IF NOT EXISTS leaderboard_weekly_xp_desc_idx
  ON public.leaderboard (week_key, weekly_xp DESC);

-- Retire stale insert/update RLS policies as well as the already-revoked grants.
ALTER TABLE public.leaderboard ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.leaderboard FROM PUBLIC, anon;
REVOKE INSERT, UPDATE ON TABLE public.leaderboard FROM authenticated;
GRANT SELECT, DELETE ON TABLE public.leaderboard TO authenticated;
DROP POLICY IF EXISTS auth_insert_leaderboard ON public.leaderboard;
DROP POLICY IF EXISTS auth_update_leaderboard ON public.leaderboard;

NOTIFY pgrst, 'reload schema';
