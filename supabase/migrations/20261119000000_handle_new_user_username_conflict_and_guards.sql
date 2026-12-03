-- ==============================================================================
-- STRYVEN Additive Signup Resilience Migration (DO NOT AUTO-EXECUTE IN PROD)
-- Ensures public.handle_new_user() never aborts auth.users registration on a
-- duplicate codename or OAuth 'Hunter' fallback against profiles_username_unique_key.
-- Preserves all existing profiles rows, constraints, and RLS policies.
-- ==============================================================================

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
