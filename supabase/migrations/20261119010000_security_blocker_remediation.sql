-- ==============================================================================
-- STRYVEN — Security Blocker Remediation & Convergence Migration
-- (DO NOT AUTO-EXECUTE IN PRODUCTION WITHOUT BACKUP & MANUAL APPROVAL)
--
-- Purpose:
--   Converges any environment (fresh sequential apply OR previously applied draft
--   versions of 20261114010000 / 20261114020000 / 20261119000000) to the
--   final security-remediated schema, RLS, triggers, and RPC definitions.
--   Strictly preserves all existing user data, progression, and workouts.
--
-- Execution Order:
--   1. 20261114000000_leaderboard_weekly_and_streak_integrity.sql
--   2. 20261114010000_leaderboard_and_state_integrity_hardening.sql
--   3. 20261114020000_server_authoritative_user_state_anticheat.sql
--   4. 20261119000000_handle_new_user_username_conflict_and_guards.sql
--   5. 20261119010000_security_blocker_remediation.sql (this convergence script)
-- ==============================================================================

-- 1. Schema & privilege convergence
ALTER TABLE public.user_state
  ADD COLUMN IF NOT EXISTS progression_epoch int NOT NULL DEFAULT 0;

ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workout_sessions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.workout_sessions FROM authenticated;
GRANT SELECT ON TABLE public.workout_sessions TO authenticated;

DROP POLICY IF EXISTS "insert_own_workouts" ON public.workout_sessions;
DROP POLICY IF EXISTS "update_own_workouts" ON public.workout_sessions;
DROP POLICY IF EXISTS "delete_own_workouts" ON public.workout_sessions;

-- 2. Scrub any pre-existing leaked media/private URLs on public.leaderboard
UPDATE public.leaderboard
SET background_type = 'default',
    background_value = NULL
WHERE background_type IS DISTINCT FROM 'animated'
   OR background_value IS NULL
   OR background_value !~ '^[A-Za-z0-9_-]{1,64}$';

UPDATE public.leaderboard
SET avatar = '🐺'
WHERE avatar ~* '/storage/v1/object/sign/backgrounds/';

-- 3. Conditionally revoke legacy public.save_shadow_army_state if present
DO $$
BEGIN
  IF to_regprocedure('public.save_shadow_army_state(jsonb,jsonb,integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.save_shadow_army_state(jsonb, jsonb, integer) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- 4. Re-assert canonical core quest point table & search_path-hardened helpers
CREATE OR REPLACE FUNCTION public.stryven_canonical_core_task_points(p_id text)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE p_id
    WHEN 'sleep' THEN 60::bigint
    WHEN 'train' THEN 100::bigint
    WHEN 'pray' THEN 50::bigint
    WHEN 'work' THEN 90::bigint
    WHEN 'eat_healthy' THEN 50::bigint
    WHEN 'read_quran' THEN 50::bigint
    WHEN 'water' THEN 40::bigint
    ELSE NULL::bigint
  END;
$$;

REVOKE ALL ON FUNCTION public.stryven_canonical_core_task_points(text) FROM PUBLIC, anon, authenticated;

-- 5. Re-assert hardened handle_new_user() trigger function (with whitespace normalization & collision suffix loop)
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

  v_candidate := 'H-' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 18);
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, v_candidate)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 6. Re-assert hardened user_state & leaderboard triggers (SET search_path = '', legacy tolerance, URL scrub)
CREATE OR REPLACE FUNCTION public.enforce_user_state_progression()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_daily_cap CONSTANT bigint := 10000;
  c_max_xp CONSTANT bigint := 100000000;

  v_new_xp bigint;
  v_new_daily_xp bigint;
  v_new_total_points bigint;
  v_new_streak int;
  v_new_best_streak int;
  v_new_reset_date date;
  v_new_active_date date;

  v_old_xp bigint;
  v_old_daily_xp_raw bigint;
  v_old_daily_xp bigint;
  v_old_total_points bigint;
  v_old_streak int;
  v_old_best_streak int;
  v_old_reset_date date;
  v_old_active_date date;
  v_effective_max_xp bigint;
  v_effective_max_points bigint;

  v_xp_delta bigint;
  v_points_delta bigint;
  v_real_days bigint;
  v_date_span bigint;
  v_max_gain bigint;
  v_is_clean_reset boolean;
  v_elem jsonb;
  v_elem_date text;
  v_elem_xp bigint;
  v_old_elem_xp bigint;
BEGIN
  IF NEW.state IS NULL OR jsonb_typeof(NEW.state) <> 'object' THEN
    RAISE EXCEPTION 'user_state.state must be a JSON object' USING ERRCODE = '22023';
  END IF;

  v_new_xp := public.stryven_try_parse_bigint(NEW.state->>'xp', 0);
  v_new_daily_xp := public.stryven_try_parse_bigint(NEW.state->>'dailyXp', 0);
  v_new_total_points := public.stryven_try_parse_bigint(NEW.state->>'totalPoints', 0);
  v_new_streak := public.stryven_try_parse_int(NEW.state->>'streak', 0);
  v_new_best_streak := public.stryven_try_parse_int(NEW.state->>'bestStreak', 0);
  v_new_reset_date := public.stryven_try_parse_date(NEW.state->>'lastDailyResetDate');
  v_new_active_date := public.stryven_try_parse_date(NEW.state->>'lastActiveDate');

  IF v_new_xp < 0 THEN
    RAISE EXCEPTION 'xp out of bounds' USING ERRCODE = '22023';
  END IF;
  IF v_new_daily_xp < 0 THEN
    RAISE EXCEPTION 'dailyXp cannot be negative' USING ERRCODE = '22023';
  END IF;
  IF v_new_total_points < 0 THEN
    RAISE EXCEPTION 'totalPoints out of bounds' USING ERRCODE = '22023';
  END IF;
  IF v_new_streak < 0 OR v_new_best_streak < 0 THEN
    RAISE EXCEPTION 'streak values cannot be negative' USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_new_xp > c_max_xp THEN
      RAISE EXCEPTION 'xp out of bounds' USING ERRCODE = '22023';
    END IF;
    IF v_new_daily_xp > c_daily_cap THEN
      RAISE EXCEPTION 'dailyXp exceeds daily cap (% max)', c_daily_cap USING ERRCODE = '42501';
    END IF;
    IF v_new_total_points > c_max_xp THEN
      RAISE EXCEPTION 'totalPoints out of bounds' USING ERRCODE = '22023';
    END IF;
    IF v_new_reset_date IS NOT NULL AND (v_new_reset_date > CURRENT_DATE + 1 OR v_new_reset_date < DATE '2024-01-01') THEN
      RAISE EXCEPTION 'Invalid lastDailyResetDate' USING ERRCODE = '22023';
    END IF;
    IF v_new_active_date IS NOT NULL AND (v_new_active_date > CURRENT_DATE + 1 OR v_new_active_date < DATE '2024-01-01') THEN
      RAISE EXCEPTION 'Invalid lastActiveDate' USING ERRCODE = '22023';
    END IF;

    IF v_new_xp > c_daily_cap THEN
      RAISE EXCEPTION 'Initial account xp exceeds single-day ceiling' USING ERRCODE = '42501';
    END IF;
    IF v_new_streak > 1 THEN
      RAISE EXCEPTION 'Initial account streak cannot exceed 1' USING ERRCODE = '42501';
    END IF;
    v_new_best_streak := GREATEST(v_new_streak, LEAST(v_new_best_streak, 1));
  ELSE
    v_old_xp := GREATEST(0::bigint, public.stryven_try_parse_bigint(OLD.state->>'xp', 0));
    v_old_daily_xp_raw := GREATEST(0::bigint, public.stryven_try_parse_bigint(OLD.state->>'dailyXp', 0));
    v_old_daily_xp := LEAST(c_daily_cap, v_old_daily_xp_raw);
    v_old_total_points := GREATEST(0::bigint, public.stryven_try_parse_bigint(OLD.state->>'totalPoints', 0));
    v_old_streak := GREATEST(0, public.stryven_try_parse_int(OLD.state->>'streak', 0));
    v_old_best_streak := GREATEST(v_old_streak, public.stryven_try_parse_int(OLD.state->>'bestStreak', 0));
    v_old_reset_date := public.stryven_try_parse_date(OLD.state->>'lastDailyResetDate');
    v_old_active_date := public.stryven_try_parse_date(OLD.state->>'lastActiveDate');

    v_effective_max_xp := CASE WHEN v_new_xp <= v_old_xp THEN GREATEST(c_max_xp, v_old_xp) ELSE c_max_xp END;
    v_effective_max_points := CASE WHEN v_new_total_points <= v_old_total_points THEN GREATEST(c_max_xp, v_old_total_points) ELSE c_max_xp END;

    IF v_new_xp > v_effective_max_xp THEN
      RAISE EXCEPTION 'xp out of bounds' USING ERRCODE = '22023';
    END IF;
    IF v_new_total_points > v_effective_max_points THEN
      RAISE EXCEPTION 'totalPoints out of bounds' USING ERRCODE = '22023';
    END IF;

    IF v_new_daily_xp > c_daily_cap THEN
      IF v_old_daily_xp_raw > c_daily_cap AND v_new_daily_xp <= v_old_daily_xp_raw THEN
        v_new_daily_xp := c_daily_cap;
        NEW.state := jsonb_set(NEW.state, '{dailyXp}', to_jsonb(c_daily_cap), true);
      ELSE
        RAISE EXCEPTION 'dailyXp exceeds daily cap (% max)', c_daily_cap USING ERRCODE = '42501';
      END IF;
    END IF;

    IF v_new_reset_date IS DISTINCT FROM v_old_reset_date AND v_new_reset_date IS NOT NULL
       AND (v_new_reset_date > CURRENT_DATE + 1 OR v_new_reset_date < DATE '2024-01-01') THEN
      RAISE EXCEPTION 'Invalid lastDailyResetDate' USING ERRCODE = '22023';
    END IF;
    IF v_new_active_date IS DISTINCT FROM v_old_active_date AND v_new_active_date IS NOT NULL
       AND (v_new_active_date > CURRENT_DATE + 1 OR v_new_active_date < DATE '2024-01-01') THEN
      RAISE EXCEPTION 'Invalid lastActiveDate' USING ERRCODE = '22023';
    END IF;

    v_is_clean_reset := (
      v_new_xp = 0 AND v_new_daily_xp = 0 AND v_new_total_points = 0 AND v_new_streak = 0
    );

    IF v_is_clean_reset THEN
      v_new_best_streak := 0;
    ELSE
      v_xp_delta := v_new_xp - v_old_xp;
      v_points_delta := v_new_total_points - v_old_total_points;

      IF v_old_reset_date IS NOT NULL AND v_new_reset_date IS NOT NULL AND v_new_reset_date < v_old_reset_date THEN
        IF v_xp_delta > 0 OR v_points_delta > 0 THEN
          RAISE EXCEPTION 'Cannot backdate lastDailyResetDate while gaining XP' USING ERRCODE = '42501';
        END IF;
      END IF;

      IF v_xp_delta > 0 OR v_points_delta > 0 THEN
        IF v_new_reset_date IS NOT DISTINCT FROM v_old_reset_date THEN
          v_max_gain := GREATEST(0::bigint, c_daily_cap - v_old_daily_xp);
          IF v_xp_delta > v_max_gain OR v_points_delta > v_max_gain THEN
            RAISE EXCEPTION 'Daily XP cap exceeded (% remaining today)', v_max_gain USING ERRCODE = '42501';
          END IF;
          IF v_xp_delta > 0 AND v_new_daily_xp < (v_old_daily_xp + v_xp_delta) THEN
            RAISE EXCEPTION 'dailyXp must reflect awarded XP gains' USING ERRCODE = '42501';
          END IF;
        ELSE
          v_real_days := GREATEST(1::bigint, (CURRENT_DATE - (COALESCE(OLD.updated_at, now()) AT TIME ZONE 'UTC')::date)::bigint + 2);
          v_date_span := CASE
            WHEN v_old_reset_date IS NOT NULL AND v_new_reset_date IS NOT NULL
              THEN GREATEST(1::bigint, (v_new_reset_date - v_old_reset_date)::bigint + 1)
            ELSE 2::bigint
          END;
          v_max_gain := LEAST(v_real_days, v_date_span) * c_daily_cap;
          IF v_xp_delta > v_max_gain OR v_points_delta > v_max_gain THEN
            RAISE EXCEPTION 'Multi-day XP gain exceeds allowed daily cap ceiling' USING ERRCODE = '42501';
          END IF;
        END IF;
      END IF;

      IF v_new_streak > v_old_streak THEN
        IF v_new_active_date IS NULL OR (v_old_active_date IS NOT NULL AND v_new_active_date <= v_old_active_date) THEN
          RAISE EXCEPTION 'Streak cannot increment twice on the same or earlier active date' USING ERRCODE = '42501';
        END IF;
        IF v_new_streak > (v_old_streak + 1) THEN
          RAISE EXCEPTION 'Streak cannot increase by more than 1 per active day' USING ERRCODE = '42501';
        END IF;
      END IF;

      IF v_new_best_streak > GREATEST(v_old_best_streak, v_new_streak) THEN
        RAISE EXCEPTION 'bestStreak cannot exceed verified peak streak' USING ERRCODE = '42501';
      END IF;
      v_new_best_streak := GREATEST(v_new_best_streak, v_new_streak);

      IF (NEW.state->'history') IS DISTINCT FROM (OLD.state->'history') AND jsonb_typeof(NEW.state->'history') = 'array' THEN
        FOR v_elem IN SELECT value FROM jsonb_array_elements(NEW.state->'history') LOOP
          v_elem_date := v_elem->>'date';
          v_elem_xp := public.stryven_try_parse_bigint(v_elem->>'xpGained', 0);
          IF v_elem_xp < 0 THEN
            RAISE EXCEPTION 'History xpGained cannot be negative' USING ERRCODE = '22023';
          END IF;
          IF v_elem_xp > c_daily_cap THEN
            SELECT COALESCE(MAX(public.stryven_try_parse_bigint(old_elem->>'xpGained', 0)), -1)
              INTO v_old_elem_xp
            FROM jsonb_array_elements(COALESCE(OLD.state->'history', '[]'::jsonb)) AS old_elem
            WHERE old_elem->>'date' = v_elem_date;
            IF v_old_elem_xp IS NULL OR v_elem_xp <> v_old_elem_xp THEN
              RAISE EXCEPTION 'History entry xpGained exceeds daily cap' USING ERRCODE = '42501';
            END IF;
          END IF;
        END LOOP;
      END IF;
    END IF;
  END IF;

  NEW.state := jsonb_set(NEW.state, '{level}', to_jsonb(public.stryven_level_from_xp(v_new_xp)), true);
  NEW.state := jsonb_set(NEW.state, '{bestStreak}', to_jsonb(v_new_best_streak), true);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_user_state_progression() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enforce_leaderboard_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_xp bigint;
BEGIN
  v_xp := GREATEST(0::bigint, LEAST(100000000::bigint, COALESCE(NEW.xp, 0)));
  NEW.xp := v_xp;
  NEW.weekly_xp := GREATEST(0::bigint, LEAST(v_xp, LEAST(70000::bigint, COALESCE(NEW.weekly_xp, 0))));
  NEW.total_points := GREATEST(0::bigint, LEAST(100000000::bigint, COALESCE(NEW.total_points, 0)));
  NEW.streak := GREATEST(0, COALESCE(NEW.streak, 0));
  NEW.best_streak := GREATEST(NEW.streak, GREATEST(0, COALESCE(NEW.best_streak, 0)));
  NEW.discipline_score := GREATEST(0, LEAST(100, COALESCE(NEW.discipline_score, 0)));
  NEW.tasks_completed := GREATEST(0, COALESCE(NEW.tasks_completed, 0));
  NEW.level := public.stryven_level_from_xp(v_xp);
  NEW.username := COALESCE(NULLIF(LEFT(BTRIM(NEW.username), 24), ''), 'Hunter');
  NEW.week_key := COALESCE(LEFT(BTRIM(NEW.week_key), 12), '');

  IF NEW.avatar IS NULL OR BTRIM(NEW.avatar) = '' THEN
    NEW.avatar := '🐺';
  ELSIF NEW.avatar ~* '/storage/v1/object/sign/backgrounds/' THEN
    NEW.avatar := '🐺';
  ELSIF NEW.avatar ~* '^(https?:|data:|blob:|javascript:)' THEN
    IF NOT (
      NEW.avatar ~* '^https://[^\s"''()<>\\]+$'
      OR NEW.avatar ~* '^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$'
    ) THEN
      NEW.avatar := '🐺';
    END IF;
  END IF;

  IF NEW.background_type = 'animated' AND NEW.background_value ~ '^[A-Za-z0-9_-]{1,64}$' THEN
    NEW.background_value := BTRIM(NEW.background_value);
  ELSE
    NEW.background_type := 'default';
    NEW.background_value := NULL;
  END IF;

  IF v_xp >= 75000 THEN
    NEW.rank_id := 'SYSTEM_OVERLORD'; NEW.rank_name := 'The System Overlord'; NEW.rank_emoji := '◉';
  ELSIF v_xp >= 70500 THEN
    NEW.rank_id := 'SHADOW_KING'; NEW.rank_name := 'Shadow King'; NEW.rank_emoji := '♜';
  ELSIF v_xp >= 65500 THEN
    NEW.rank_id := 'IMMORTAL_WARRIOR'; NEW.rank_name := 'Immortal Warrior'; NEW.rank_emoji := '∞';
  ELSIF v_xp >= 60500 THEN
    NEW.rank_id := 'MYTHIC_ONE'; NEW.rank_name := 'Mythic One'; NEW.rank_emoji := '✺';
  ELSIF v_xp >= 53500 THEN
    NEW.rank_id := 'EXECUTIONER'; NEW.rank_name := 'Executioner'; NEW.rank_emoji := '†';
  ELSIF v_xp >= 46500 THEN
    NEW.rank_id := 'DOOM_BRINGER'; NEW.rank_name := 'Doom Bringer'; NEW.rank_emoji := '✹';
  ELSIF v_xp >= 40000 THEN
    NEW.rank_id := 'NIGHTMARE_BRINGER'; NEW.rank_name := 'Nightmare Bringer'; NEW.rank_emoji := '☾';
  ELSIF v_xp >= 34000 THEN
    NEW.rank_id := 'ELITE_SLAYER'; NEW.rank_name := 'Elite Slayer'; NEW.rank_emoji := '✠';
  ELSIF v_xp >= 28500 THEN
    NEW.rank_id := 'SHADOW_MONARCH'; NEW.rank_name := 'Shadow Monarch'; NEW.rank_emoji := '♛';
  ELSIF v_xp >= 23500 THEN
    NEW.rank_id := 'SHADOW_HUNTER'; NEW.rank_name := 'Shadow Hunter'; NEW.rank_emoji := '⟐';
  ELSIF v_xp >= 19000 THEN
    NEW.rank_id := 'SS_SHADOW_DARK'; NEW.rank_name := 'SS Shadow Dark'; NEW.rank_emoji := '◐';
  ELSIF v_xp >= 15000 THEN
    NEW.rank_id := 'SS_DARK'; NEW.rank_name := 'SS Dark'; NEW.rank_emoji := '◉';
  ELSIF v_xp >= 11500 THEN
    NEW.rank_id := 'SS'; NEW.rank_name := 'SS-Rank'; NEW.rank_emoji := 'ϟ';
  ELSIF v_xp >= 8500 THEN
    NEW.rank_id := 'S'; NEW.rank_name := 'S-Rank'; NEW.rank_emoji := '⚔';
  ELSIF v_xp >= 6000 THEN
    NEW.rank_id := 'A'; NEW.rank_name := 'A-Rank'; NEW.rank_emoji := '✪';
  ELSIF v_xp >= 4000 THEN
    NEW.rank_id := 'B'; NEW.rank_name := 'B-Rank'; NEW.rank_emoji := '✧';
  ELSIF v_xp >= 2400 THEN
    NEW.rank_id := 'C'; NEW.rank_name := 'C-Rank'; NEW.rank_emoji := '✦';
  ELSIF v_xp >= 1200 THEN
    NEW.rank_id := 'D'; NEW.rank_name := 'D-Rank'; NEW.rank_emoji := '⬢';
  ELSIF v_xp >= 400 THEN
    NEW.rank_id := 'F'; NEW.rank_name := 'F-Rank'; NEW.rank_emoji := '◆';
  ELSE
    NEW.rank_id := 'E'; NEW.rank_name := 'E-Rank'; NEW.rank_emoji := '◈';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_leaderboard_integrity() FROM PUBLIC, anon, authenticated;

-- 7. Pin search_path = '' on all immutable/helper functions (idempotent convergence)
ALTER FUNCTION public.stryven_level_from_xp(bigint) SET search_path = '';
ALTER FUNCTION public.stryven_iso_week_key(date) SET search_path = '';
ALTER FUNCTION public.stryven_try_parse_date(text) SET search_path = '';
ALTER FUNCTION public.stryven_try_parse_bigint(text, bigint) SET search_path = '';
ALTER FUNCTION public.stryven_try_parse_int(text, int) SET search_path = '';
ALTER FUNCTION public.stryven_build_default_state(date, text) SET search_path = '';
ALTER FUNCTION public.stryven_resolve_today(text) SET search_path = '';
ALTER FUNCTION public.stryven_count_total_quests(jsonb, text) SET search_path = '';

-- 8. Converge sync_my_leaderboard_entry (profiles canonical username + media scrub)
CREATE OR REPLACE FUNCTION public.sync_my_leaderboard_entry(p_today_key text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_state jsonb;
  v_profile_username text;
  v_show_on_lb boolean;
  v_today date;
  v_parsed_today date;
  v_week_start date;
  v_week_key text;

  v_xp bigint;
  v_level int;
  v_total_points bigint;
  v_daily_xp bigint;
  v_weekly_xp bigint := 0;
  v_saw_today boolean := false;
  v_streak int;
  v_best_streak int;

  v_today_reset_key text;
  v_prior_quests int := 0;
  v_today_hist_quests int := 0;
  v_live_today_quests int := 0;
  v_tasks_completed int := 0;

  v_enabled_main int := 0;
  v_done_main int := 0;
  v_custom_total int := 0;
  v_done_custom int := 0;
  v_total_possible int := 0;
  v_discipline_score int := 0;

  v_username text;
  v_avatar text;
  v_aura_id text;
  v_aura_color text;
  v_bg_type text;
  v_bg_value text;
  v_bg_id text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT state
    INTO v_state
  FROM public.user_state
  WHERE user_id = v_uid;

  IF v_state IS NULL OR jsonb_typeof(v_state) <> 'object' THEN
    RETURN false;
  END IF;

  v_show_on_lb := COALESCE((v_state->'privacy'->>'showOnLeaderboard'), 'true') <> 'false';
  IF NOT v_show_on_lb THEN
    DELETE FROM public.leaderboard WHERE user_id = v_uid;
    RETURN true;
  END IF;

  v_parsed_today := public.stryven_try_parse_date(p_today_key);
  IF v_parsed_today IS NOT NULL AND v_parsed_today BETWEEN (CURRENT_DATE - 1) AND (CURRENT_DATE + 1) THEN
    v_today := v_parsed_today;
  ELSE
    v_today := CURRENT_DATE;
  END IF;

  v_week_start := date_trunc('week', v_today)::date;
  v_week_key := public.stryven_iso_week_key(v_today);

  v_xp := GREATEST(0::bigint, LEAST(100000000::bigint, public.stryven_try_parse_bigint(v_state->>'xp', 0)));
  v_level := public.stryven_level_from_xp(v_xp);
  v_total_points := GREATEST(0::bigint, LEAST(100000000::bigint, public.stryven_try_parse_bigint(v_state->>'totalPoints', 0)));
  v_daily_xp := GREATEST(0::bigint, LEAST(10000::bigint, public.stryven_try_parse_bigint(v_state->>'dailyXp', 0)));
  v_streak := GREATEST(0, public.stryven_try_parse_int(v_state->>'streak', 0));
  v_best_streak := GREATEST(v_streak, GREATEST(0, public.stryven_try_parse_int(v_state->>'bestStreak', 0)));

  v_today_reset_key := COALESCE(NULLIF(BTRIM(v_state->>'lastDailyResetDate'), ''), to_char(v_today, 'YYYY-MM-DD'));

  IF jsonb_typeof(v_state->'history') = 'array' THEN
    SELECT
      COALESCE(SUM(CASE WHEN d.rec_date = v_today THEN GREATEST(d.max_xp, v_daily_xp) ELSE d.max_xp END), 0),
      COALESCE(BOOL_OR(d.rec_date = v_today), false)
    INTO v_weekly_xp, v_saw_today
    FROM (
      SELECT
        public.stryven_try_parse_date(elem->>'date') AS rec_date,
        MAX(GREATEST(0::bigint, LEAST(10000::bigint, public.stryven_try_parse_bigint(elem->>'xpGained', 0)))) AS max_xp
      FROM jsonb_array_elements(v_state->'history') AS elem
      WHERE public.stryven_try_parse_date(elem->>'date') BETWEEN v_week_start AND v_today
      GROUP BY 1
    ) AS d;

    SELECT
      COALESCE(SUM(CASE WHEN q.date_key <> v_today_reset_key THEN q.max_quests ELSE 0 END), 0)::int,
      COALESCE(MAX(CASE WHEN q.date_key = v_today_reset_key THEN q.max_quests ELSE 0 END), 0)::int
    INTO v_prior_quests, v_today_hist_quests
    FROM (
      SELECT
        COALESCE(elem->>'date', '') AS date_key,
        MAX(
          COALESCE((SELECT count(*) FROM jsonb_each(COALESCE(elem->'coreCompleted', '{}'::jsonb)) AS e(k, v) WHERE e.v = 'true'::jsonb), 0)
          + COALESCE((SELECT count(*) FROM jsonb_each(COALESCE(elem->'customCompleted', '{}'::jsonb)) AS e(k, v) WHERE e.v = 'true'::jsonb), 0)
        ) AS max_quests
      FROM jsonb_array_elements(v_state->'history') AS elem
      WHERE NULLIF(BTRIM(elem->>'date'), '') IS NOT NULL
      GROUP BY 1
    ) AS q;
  END IF;

  IF NOT v_saw_today THEN
    v_weekly_xp := v_weekly_xp + v_daily_xp;
  END IF;
  v_weekly_xp := LEAST(v_xp, LEAST(70000::bigint, GREATEST(0::bigint, v_weekly_xp)));

  SELECT
    COALESCE((SELECT count(*) FROM jsonb_each(COALESCE(v_state->'coreCompleted', '{}'::jsonb)) AS e(k, v) WHERE e.v = 'true'::jsonb), 0)
    + COALESCE((SELECT count(*) FROM jsonb_each(COALESCE(v_state->'customCompleted', '{}'::jsonb)) AS e(k, v) WHERE e.v = 'true'::jsonb), 0)
    INTO v_live_today_quests;

  v_tasks_completed := v_prior_quests + GREATEST(v_today_hist_quests, v_live_today_quests);

  IF jsonb_typeof(v_state->'mainTasks') = 'array' THEN
    SELECT
      count(*) FILTER (WHERE COALESCE((t->>'enabled'), 'true') <> 'false'),
      count(*) FILTER (WHERE COALESCE((t->>'enabled'), 'true') <> 'false' AND COALESCE((v_state->'coreCompleted'->>(t->>'id')), 'false') = 'true')
    INTO v_enabled_main, v_done_main
    FROM jsonb_array_elements(v_state->'mainTasks') AS t;
  END IF;

  IF jsonb_typeof(v_state->'customTasks') = 'array' THEN
    SELECT
      count(*),
      count(*) FILTER (WHERE COALESCE((v_state->'customCompleted'->>(t->>'id')), 'false') = 'true')
    INTO v_custom_total, v_done_custom
    FROM jsonb_array_elements(v_state->'customTasks') AS t;
  END IF;

  v_total_possible := v_enabled_main + v_custom_total;
  IF v_total_possible > 0 THEN
    v_discipline_score := GREATEST(0, LEAST(100, round(((v_done_main + v_done_custom)::numeric / v_total_possible::numeric) * 100)::int));
  END IF;

  SELECT username
    INTO v_profile_username
  FROM public.profiles
  WHERE id = v_uid;

  v_username := COALESCE(
    NULLIF(LEFT(BTRIM(v_profile_username), 24), ''),
    NULLIF(LEFT(BTRIM(v_state->>'username'), 24), ''),
    'Hunter'
  );
  v_avatar := COALESCE(NULLIF(BTRIM(v_state->>'avatar'), ''), '🐺');
  v_aura_id := COALESCE(v_state->'equipped'->>'aura', '');
  v_aura_color := CASE v_aura_id
    WHEN 'ember' THEN '#ff7a18'
    WHEN 'breeze' THEN '#7dd3fc'
    WHEN 'mist' THEN '#cbd5e1'
    WHEN 'stone' THEN '#a8a29e'
    WHEN 'bronze' THEN '#b45309'
    WHEN 'frost' THEN '#38bdf8'
    WHEN 'storm' THEN '#6366f1'
    WHEN 'crimson' THEN '#ef4444'
    WHEN 'azure' THEN '#3b82f6'
    WHEN 'phantom' THEN '#8b5cf6'
    WHEN 'void' THEN '#1e1b4b'
    WHEN 'eclipse' THEN '#4c1d95'
    WHEN 'inferno' THEN '#dc2626'
    WHEN 'celestial' THEN '#fbbf24'
    WHEN 'titan' THEN '#0ea5e9'
    WHEN 'shadow_monarch' THEN '#7c3aed'
    WHEN 'shadow' THEN '#7c3aed'
    WHEN 'solar' THEN '#f59e0b'
    WHEN 'dragon' THEN '#16a34a'
    WHEN 'divine' THEN '#fde68a'
    WHEN 'eternal' THEN '#a78bfa'
    WHEN 'abyss' THEN '#0f172a'
    WHEN 'cosmic' THEN '#6366f1'
    WHEN 'chaos' THEN '#be123c'
    WHEN 'infinity' THEN '#0891b2'
    WHEN 'ragnarok' THEN '#b91c1c'
    WHEN 'sung' THEN '#facc15'
    WHEN 'black_flame' THEN '#18181b'
    WHEN 'blood_moon' THEN '#dc2626'
    WHEN 'necromancer' THEN '#4c1d95'
    WHEN 'world_breaker' THEN '#f59e0b'
    WHEN 'dimensional' THEN '#06b6d4'
    WHEN 'eclipse_monarch' THEN '#7c3aed'
    WHEN 'genesis' THEN '#fde68a'
    WHEN 'void_king' THEN '#1e1b4b'
    WHEN 'ascended_shadow' THEN '#a78bfa'
    ELSE CASE
      WHEN (v_state->'theme'->>'accentColor') ~ '^#[0-9A-Fa-f]{6}$' THEN (v_state->'theme'->>'accentColor')
      ELSE '#ff7a18'
    END
  END;
  v_bg_type := COALESCE(NULLIF(BTRIM(v_state->>'backgroundType'), ''), 'default');
  v_bg_id := NULLIF(BTRIM(v_state->>'selectedBackgroundId'), '');
  IF v_bg_type = 'animated' AND v_bg_id IS NOT NULL AND v_bg_id ~ '^[A-Za-z0-9_-]{1,64}$' THEN
    v_bg_value := v_bg_id;
  ELSE
    v_bg_type := 'default';
    v_bg_value := NULL;
  END IF;

  INSERT INTO public.leaderboard (
    user_id, username, avatar, xp, weekly_xp, week_key, level,
    total_points, streak, best_streak, discipline_score, tasks_completed,
    rank_id, rank_name, rank_emoji, aura_color, background_type, background_value, updated_at
  )
  VALUES (
    v_uid, v_username, v_avatar, v_xp, v_weekly_xp, v_week_key, v_level,
    v_total_points, v_streak, v_best_streak, v_discipline_score, v_tasks_completed,
    'E', 'E-Rank', '◈', v_aura_color, v_bg_type, v_bg_value, now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    username = EXCLUDED.username,
    avatar = EXCLUDED.avatar,
    xp = EXCLUDED.xp,
    weekly_xp = EXCLUDED.weekly_xp,
    week_key = EXCLUDED.week_key,
    level = EXCLUDED.level,
    total_points = EXCLUDED.total_points,
    streak = EXCLUDED.streak,
    best_streak = EXCLUDED.best_streak,
    discipline_score = EXCLUDED.discipline_score,
    tasks_completed = EXCLUDED.tasks_completed,
    rank_id = EXCLUDED.rank_id,
    rank_name = EXCLUDED.rank_name,
    rank_emoji = EXCLUDED.rank_emoji,
    aura_color = EXCLUDED.aura_color,
    background_type = EXCLUDED.background_type,
    background_value = EXCLUDED.background_value,
    updated_at = now();

  RETURN true;
END;
$$;

-- 9. Converge rollover & reward/streak helpers
CREATE OR REPLACE FUNCTION public.stryven_perform_daily_rollover(
  p_state jsonb,
  p_today date
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
  v_today_text text := to_char(p_today, 'YYYY-MM-DD');
  v_week_key text := public.stryven_iso_week_key(p_today);
  v_prev_reset_date date := public.stryven_try_parse_date(p_state->>'lastDailyResetDate');
  v_streak int;
  v_best_streak int;
  v_shield int;
  v_last_active date;
  v_diff int;
  v_reset_core jsonb;
BEGIN
  IF COALESCE(p_state->>'weeklyMissionWeek', '') <> v_week_key
     OR jsonb_array_length(COALESCE(p_state->'weeklyMissionIds', '[]'::jsonb)) = 0 THEN
    p_state := jsonb_set(p_state, '{weeklyMissionIds}', jsonb_build_array('weekly_training_3','weekly_missions_20','weekly_clear_3','weekly_streak_5','weekly_xp_1500'), true);
    p_state := jsonb_set(p_state, '{weeklyMissionCompleted}', '{}'::jsonb, true);
    p_state := jsonb_set(p_state, '{weeklyMissionWeek}', to_jsonb(v_week_key), true);
  END IF;

  IF v_prev_reset_date IS NULL OR p_today > v_prev_reset_date THEN
    v_streak := GREATEST(0, public.stryven_try_parse_int(p_state->>'streak', 0));
    v_best_streak := GREATEST(v_streak, public.stryven_try_parse_int(p_state->>'bestStreak', 0));
    v_shield := GREATEST(0, public.stryven_try_parse_int(p_state->>'streakShield', 0));
    v_last_active := public.stryven_try_parse_date(p_state->>'lastActiveDate');
    IF v_last_active IS NOT NULL AND v_streak > 0 THEN
      v_diff := (p_today - v_last_active);
      IF v_diff = 2 AND v_shield > 0 THEN
        v_shield := v_shield - 1;
      ELSIF v_diff >= 2 THEN
        v_streak := 0;
      END IF;
    END IF;

    SELECT COALESCE(jsonb_object_agg(t->>'id', false), '{}'::jsonb)
      INTO v_reset_core
    FROM jsonb_array_elements(COALESCE(p_state->'mainTasks', '[]'::jsonb)) AS t
    WHERE COALESCE((t->>'enabled'), 'true') <> 'false'
      AND NULLIF(BTRIM(t->>'id'), '') IS NOT NULL;

    p_state := jsonb_set(p_state, '{coreCompleted}', COALESCE(v_reset_core, '{}'::jsonb), true);
    p_state := jsonb_set(p_state, '{customCompleted}', '{}'::jsonb, true);
    p_state := jsonb_set(p_state, '{dailyXp}', '0'::jsonb, true);
    p_state := jsonb_set(p_state, '{dailyPoints}', '0'::jsonb, true);
    p_state := jsonb_set(p_state, '{lastDailyResetDate}', to_jsonb(v_today_text), true);
    p_state := jsonb_set(p_state, '{workoutsCompletedToday}', '0'::jsonb, true);
    p_state := jsonb_set(p_state, '{workoutRewardsClaimedToday}', jsonb_build_object('push',false,'pull',false,'leg',false), true);
    p_state := jsonb_set(p_state, '{dungeonClearedToday}', 'false'::jsonb, true);
    p_state := jsonb_set(p_state, '{dailyChallengeIds}', (
      SELECT COALESCE(jsonb_agg(cid), '["all_main","workout_done","three_quests"]'::jsonb)
      FROM (
        SELECT cid
        FROM unnest(ARRAY['all_main','workout_done','drink_water','read_20','three_quests']) AS cid
        ORDER BY random()
        LIMIT 3
      ) AS sub
    ), true);
    p_state := jsonb_set(p_state, '{dailyChallengeCompleted}', '{}'::jsonb, true);
    p_state := jsonb_set(p_state, '{dailyChallengeDate}', to_jsonb(v_today_text), true);
    p_state := jsonb_set(p_state, '{streak}', to_jsonb(v_streak), true);
    p_state := jsonb_set(p_state, '{bestStreak}', to_jsonb(v_best_streak), true);
    p_state := jsonb_set(p_state, '{streakShield}', to_jsonb(v_shield), true);
  END IF;

  RETURN p_state;
END;
$$;

CREATE OR REPLACE FUNCTION public.stryven_apply_reward_and_streak(
  p_state jsonb,
  p_today date,
  p_xp_req bigint,
  p_points_req bigint,
  p_coins_delta bigint,
  p_apply_double_xp boolean DEFAULT true,
  p_mark_streak boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
  c_daily_cap CONSTANT bigint := 10000;
  c_max_xp CONSTANT bigint := 100000000;
  v_today_text text := to_char(p_today, 'YYYY-MM-DD');

  v_xp bigint;
  v_daily_xp bigint;
  v_total_points bigint;
  v_daily_points bigint;
  v_coins bigint;

  v_double_until bigint;
  v_now_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  v_mult int := 1;
  v_effective_req bigint;
  v_remaining bigint;
  v_awarded_xp bigint;
  v_new_daily_xp bigint;

  v_streak int;
  v_best_streak int;
  v_shield int;
  v_last_active_str text;
  v_last_active date;
  v_diff int;

  v_enabled_main int := 0;
  v_done_main int := 0;
  v_custom_total int := 0;
  v_done_custom int := 0;
  v_total_possible int := 0;
  v_all_main boolean := false;
  v_discipline int := 0;
  v_workouts_today int;
  v_dungeon_today boolean;
  v_day_rec jsonb;
  v_history jsonb;
BEGIN
  p_state := public.stryven_perform_daily_rollover(p_state, p_today);

  v_xp := GREATEST(0::bigint, public.stryven_try_parse_bigint(p_state->>'xp', 0));
  v_daily_xp := GREATEST(0::bigint, LEAST(c_daily_cap, public.stryven_try_parse_bigint(p_state->>'dailyXp', 0)));
  v_total_points := GREATEST(0::bigint, public.stryven_try_parse_bigint(p_state->>'totalPoints', 0));
  v_daily_points := GREATEST(0::bigint, public.stryven_try_parse_bigint(p_state->>'dailyPoints', 0));
  v_coins := GREATEST(0::bigint, public.stryven_try_parse_bigint(p_state->>'coins', 0));
  v_double_until := public.stryven_try_parse_bigint(p_state->>'doubleXpUntil', 0);
  v_streak := GREATEST(0, public.stryven_try_parse_int(p_state->>'streak', 0));
  v_best_streak := GREATEST(v_streak, public.stryven_try_parse_int(p_state->>'bestStreak', 0));
  v_shield := GREATEST(0, public.stryven_try_parse_int(p_state->>'streakShield', 0));
  v_last_active_str := NULLIF(BTRIM(p_state->>'lastActiveDate'), '');
  v_workouts_today := GREATEST(0, public.stryven_try_parse_int(p_state->>'workoutsCompletedToday', 0));
  v_dungeon_today := COALESCE((p_state->>'dungeonClearedToday'), 'false') = 'true';

  IF p_apply_double_xp AND v_double_until > v_now_ms THEN
    v_mult := 2;
  END IF;

  v_effective_req := GREATEST(0::bigint, COALESCE(p_xp_req, 0)) * v_mult;
  v_remaining := GREATEST(0::bigint, c_daily_cap - v_daily_xp);
  v_awarded_xp := LEAST(v_effective_req, v_remaining);
  v_new_daily_xp := LEAST(c_daily_cap, v_daily_xp + v_awarded_xp);

  p_points_req := LEAST(GREATEST(0::bigint, COALESCE(p_points_req, 0)), v_remaining);

  v_xp := LEAST(c_max_xp, v_xp + v_awarded_xp);
  v_total_points := LEAST(c_max_xp, v_total_points + p_points_req);
  v_daily_points := v_daily_points + p_points_req;
  v_coins := GREATEST(0::bigint, v_coins + COALESCE(p_coins_delta, 0));

  p_state := jsonb_set(p_state, '{xp}', to_jsonb(v_xp), true);
  p_state := jsonb_set(p_state, '{level}', to_jsonb(public.stryven_level_from_xp(v_xp)), true);
  p_state := jsonb_set(p_state, '{dailyXp}', to_jsonb(v_new_daily_xp), true);
  p_state := jsonb_set(p_state, '{totalPoints}', to_jsonb(v_total_points), true);
  p_state := jsonb_set(p_state, '{dailyPoints}', to_jsonb(v_daily_points), true);
  p_state := jsonb_set(p_state, '{coins}', to_jsonb(v_coins), true);

  IF p_mark_streak THEN
    IF v_last_active_str IS DISTINCT FROM v_today_text THEN
      v_last_active := public.stryven_try_parse_date(v_last_active_str);
      IF v_last_active IS NULL THEN
        v_streak := GREATEST(1, v_streak + 1);
        v_last_active_str := v_today_text;
      ELSE
        v_diff := (p_today - v_last_active);
        IF v_diff = 1 OR v_streak = 0 THEN
          v_streak := v_streak + 1;
          v_last_active_str := v_today_text;
        ELSIF v_diff = 2 AND v_shield > 0 THEN
          v_streak := v_streak + 1;
          v_shield := v_shield - 1;
          v_last_active_str := v_today_text;
        ELSIF v_diff > 1 THEN
          v_streak := 1;
          v_last_active_str := v_today_text;
        END IF;
      END IF;
      v_best_streak := GREATEST(v_best_streak, v_streak);
    END IF;

    p_state := jsonb_set(p_state, '{streak}', to_jsonb(v_streak), true);
    p_state := jsonb_set(p_state, '{bestStreak}', to_jsonb(v_best_streak), true);
    p_state := jsonb_set(p_state, '{streakShield}', to_jsonb(v_shield), true);
    IF v_last_active_str IS NOT NULL THEN
      p_state := jsonb_set(p_state, '{lastActiveDate}', to_jsonb(v_last_active_str), true);
    END IF;
  END IF;

  IF jsonb_typeof(p_state->'mainTasks') = 'array' THEN
    SELECT
      count(*) FILTER (WHERE COALESCE((t->>'enabled'), 'true') <> 'false'),
      count(*) FILTER (WHERE COALESCE((t->>'enabled'), 'true') <> 'false' AND COALESCE((p_state->'coreCompleted'->>(t->>'id')), 'false') = 'true')
    INTO v_enabled_main, v_done_main
    FROM jsonb_array_elements(p_state->'mainTasks') AS t;
  END IF;

  IF jsonb_typeof(p_state->'customTasks') = 'array' THEN
    SELECT
      count(*),
      count(*) FILTER (WHERE COALESCE((p_state->'customCompleted'->>(t->>'id')), 'false') = 'true')
    INTO v_custom_total, v_done_custom
    FROM jsonb_array_elements(p_state->'customTasks') AS t;
  END IF;

  v_total_possible := v_enabled_main + v_custom_total;
  IF v_total_possible > 0 THEN
    v_discipline := GREATEST(0, LEAST(100, round(((v_done_main + v_done_custom)::numeric / v_total_possible::numeric) * 100)::int));
  END IF;
  v_all_main := (v_enabled_main > 0 AND v_done_main >= v_enabled_main);

  v_day_rec := jsonb_build_object(
    'date', v_today_text,
    'coreCompleted', COALESCE(p_state->'coreCompleted', '{}'::jsonb),
    'customCompleted', COALESCE(p_state->'customCompleted', '{}'::jsonb),
    'xpGained', v_new_daily_xp,
    'pointsGained', v_daily_points,
    'workoutCompleted', (v_workouts_today > 0),
    'dungeonCleared', v_dungeon_today,
    'allMainDone', v_all_main,
    'disciplineScore', v_discipline
  );

  SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_history
  FROM jsonb_array_elements(COALESCE(p_state->'history', '[]'::jsonb)) AS elem
  WHERE (elem->>'date') IS DISTINCT FROM v_today_text;

  p_state := jsonb_set(p_state, '{history}', v_history || jsonb_build_array(v_day_rec), true);
  RETURN p_state;
END;
$$;

-- 10. Converge save_user_preferences
CREATE OR REPLACE FUNCTION public.save_user_preferences(
  p_patch jsonb DEFAULT '{}'::jsonb,
  p_today_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date;
  v_state jsonb;
  v_profile_username text;
  v_key text;
  v_val jsonb;
  v_arr jsonb;
  v_slot text;
  v_item_id text;
  v_equipped jsonb;
  v_inv jsonb;
  v_bg_url text;
  v_avatar text;
  v_username text;
  v_sub_key text;
  v_sub_val jsonb;
  v_obj jsonb;
  v_elem jsonb;
  v_tid text;
  v_canon_pts bigint;
  v_main_ids text[] := ARRAY[]::text[];
  v_custom_ids text[] := ARRAY[]::text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'Preferences patch must be a JSON object' USING ERRCODE = '22023';
  END IF;
  IF octet_length(p_patch::text) > 1048576 THEN
    RAISE EXCEPTION 'Preferences patch exceeds maximum size limit' USING ERRCODE = '22023';
  END IF;

  v_today := public.stryven_resolve_today(p_today_key);

  SELECT state INTO v_state FROM public.user_state WHERE user_id = v_uid FOR UPDATE;

  IF v_state IS NULL THEN
    SELECT username INTO v_profile_username FROM public.profiles WHERE id = v_uid;
    v_state := public.stryven_build_default_state(
      v_today,
      COALESCE(NULLIF(BTRIM(v_profile_username), ''), NULLIF(BTRIM(p_patch->>'username'), ''), 'Hunter')
    );
    INSERT INTO public.user_state (user_id, state, updated_at)
    VALUES (v_uid, v_state, now())
    ON CONFLICT (user_id) DO NOTHING;

    SELECT state INTO v_state FROM public.user_state WHERE user_id = v_uid FOR UPDATE;
  END IF;

  FOR v_key, v_val IN SELECT key, value FROM jsonb_each(p_patch) LOOP
    IF v_key = 'username' AND jsonb_typeof(v_val) = 'string' THEN
      v_username := left(btrim(regexp_replace(v_val #>> '{}', '\s+', ' ', 'g')), 20);
      IF char_length(v_username) < 3 THEN
        RAISE EXCEPTION 'Codename must be at least 3 characters' USING ERRCODE = '22023';
      END IF;
      IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE lower(username) = lower(v_username) AND id <> v_uid
      ) THEN
        RAISE EXCEPTION 'Hunter codename is already claimed' USING ERRCODE = '23505';
      END IF;
      INSERT INTO public.profiles (id, username)
      VALUES (v_uid, v_username)
      ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username;
      v_state := jsonb_set(v_state, '{username}', to_jsonb(v_username), true);

    ELSIF v_key = 'avatar' AND jsonb_typeof(v_val) = 'string' THEN
      IF octet_length(v_val #>> '{}') > 524288 THEN
        RAISE EXCEPTION 'Avatar payload exceeds size limit' USING ERRCODE = '22023';
      END IF;
      v_avatar := LEFT(BTRIM(v_val #>> '{}'), 10000);
      IF v_avatar = '' OR (
        v_avatar ~* '^(https?:|data:|blob:|javascript:)'
        AND NOT (v_avatar ~* '^https://[^\s"''()<>\\]+$' OR v_avatar ~* '^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$')
      ) THEN
        v_avatar := '🐺';
      END IF;
      v_state := jsonb_set(v_state, '{avatar}', to_jsonb(v_avatar), true);

    ELSIF v_key IN ('avatarColor', 'bannerColor') AND jsonb_typeof(v_val) = 'string' THEN
      IF (v_val #>> '{}') ~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$' THEN
        v_state := jsonb_set(v_state, ARRAY[v_key], v_val, true);
      END IF;

    ELSIF v_key = 'nameColor' AND (jsonb_typeof(v_val) = 'string' OR v_val = 'null'::jsonb) THEN
      IF v_val = 'null'::jsonb OR (v_val #>> '{}') = '' THEN
        v_state := jsonb_set(v_state, '{nameColor}', '""'::jsonb, true);
      ELSIF (v_val #>> '{}') ~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$' THEN
        v_state := jsonb_set(v_state, '{nameColor}', v_val, true);
      END IF;

    ELSIF v_key = 'theme' AND jsonb_typeof(v_val) = 'string' THEN
      IF (v_val #>> '{}') IN ('forge','void','nexus','shogun','titan','rogue','eclipse','overdrive') THEN
        v_state := jsonb_set(v_state, '{theme}', v_val, true);
      END IF;

    ELSIF v_key = 'soundEnabled' AND jsonb_typeof(v_val) = 'boolean' THEN
      v_state := jsonb_set(v_state, '{soundEnabled}', v_val, true);

    ELSIF v_key = 'notifications' AND jsonb_typeof(v_val) = 'object' THEN
      v_obj := COALESCE(v_state->'notifications', jsonb_build_object('workout',true,'water',true,'sleep',true,'reading',true,'prayer',true,'tasks',true));
      FOR v_sub_key IN SELECT unnest(ARRAY['workout','water','sleep','reading','prayer','tasks']) LOOP
        IF v_val ? v_sub_key AND jsonb_typeof(v_val->v_sub_key) = 'boolean' THEN
          v_obj := jsonb_set(v_obj, ARRAY[v_sub_key], v_val->v_sub_key, true);
        END IF;
      END LOOP;
      v_state := jsonb_set(v_state, '{notifications}', v_obj, true);

    ELSIF v_key = 'accessibility' AND jsonb_typeof(v_val) = 'object' THEN
      v_obj := COALESCE(v_state->'accessibility', jsonb_build_object('reducedMotion',false,'highContrast',false,'compactDensity',false));
      FOR v_sub_key IN SELECT unnest(ARRAY['reducedMotion','highContrast','compactDensity']) LOOP
        IF v_val ? v_sub_key AND jsonb_typeof(v_val->v_sub_key) = 'boolean' THEN
          v_obj := jsonb_set(v_obj, ARRAY[v_sub_key], v_val->v_sub_key, true);
        END IF;
      END LOOP;
      v_state := jsonb_set(v_state, '{accessibility}', v_obj, true);

    ELSIF v_key = 'privacy' AND jsonb_typeof(v_val) = 'object' THEN
      v_obj := COALESCE(v_state->'privacy', jsonb_build_object('showOnLeaderboard',true));
      IF v_val ? 'showOnLeaderboard' AND jsonb_typeof(v_val->'showOnLeaderboard') = 'boolean' THEN
        v_obj := jsonb_set(v_obj, '{showOnLeaderboard}', v_val->'showOnLeaderboard', true);
      END IF;
      v_state := jsonb_set(v_state, '{privacy}', v_obj, true);

    ELSIF v_key = 'notes' AND jsonb_typeof(v_val) = 'object' THEN
      IF (SELECT count(*) FROM jsonb_object_keys(v_val)) > 366 THEN
        RAISE EXCEPTION 'Notes entry count exceeds limit (366 max)' USING ERRCODE = '22023';
      END IF;
      v_obj := '{}'::jsonb;
      FOR v_sub_key, v_sub_val IN SELECT key, value FROM jsonb_each(v_val) LOOP
        IF v_sub_key ~ '^\d{4}-\d{2}-\d{2}$' AND jsonb_typeof(v_sub_val) = 'string' THEN
          v_obj := jsonb_set(v_obj, ARRAY[v_sub_key], to_jsonb(left(v_sub_val #>> '{}', 2000)), true);
        END IF;
      END LOOP;
      v_state := jsonb_set(v_state, '{notes}', v_obj, true);

    ELSIF v_key = 'storyChoices' AND jsonb_typeof(v_val) = 'object' THEN
      IF (SELECT count(*) FROM jsonb_object_keys(v_val)) > 50 THEN
        RAISE EXCEPTION 'storyChoices entry count exceeds limit (50 max)' USING ERRCODE = '22023';
      END IF;
      v_obj := '{}'::jsonb;
      FOR v_sub_key, v_sub_val IN SELECT key, value FROM jsonb_each(v_val) LOOP
        IF v_sub_key ~ '^[A-Za-z0-9_-]{1,64}$' AND jsonb_typeof(v_sub_val) = 'string' AND (v_sub_val #>> '{}') ~ '^[A-Za-z0-9_-]{1,64}$' THEN
          v_obj := jsonb_set(v_obj, ARRAY[v_sub_key], v_sub_val, true);
        END IF;
      END LOOP;
      v_state := jsonb_set(v_state, '{storyChoices}', v_obj, true);

    ELSIF v_key = 'backgroundType' AND jsonb_typeof(v_val) = 'string' THEN
      IF (v_val #>> '{}') IN ('default','image','video','animated') THEN
        v_state := jsonb_set(v_state, '{backgroundType}', v_val, true);
      END IF;

    ELSIF v_key IN ('customBackground', 'backgroundVideo', 'selectedBackgroundId') THEN
      IF v_val = 'null'::jsonb THEN
        v_state := jsonb_set(v_state, ARRAY[v_key], 'null'::jsonb, true);
      ELSIF jsonb_typeof(v_val) = 'string' THEN
        IF octet_length(v_val #>> '{}') > 524288 THEN
          RAISE EXCEPTION 'Media background payload exceeds size limit' USING ERRCODE = '22023';
        END IF;
        v_bg_url := BTRIM(v_val #>> '{}');
        IF v_key = 'selectedBackgroundId' THEN
          IF v_bg_url = '' THEN
            v_state := jsonb_set(v_state, '{selectedBackgroundId}', 'null'::jsonb, true);
          ELSIF v_bg_url ~ '^[A-Za-z0-9_-]{1,64}$' THEN
            v_state := jsonb_set(v_state, '{selectedBackgroundId}', to_jsonb(v_bg_url), true);
          END IF;
        ELSIF v_bg_url ~* '^https://[^\s"''()<>\\]+$' OR v_bg_url ~* '^data:(image|video)/(png|jpeg|jpg|webp|gif|mp4|webm|ogg);base64,[A-Za-z0-9+/=]+$' THEN
          v_state := jsonb_set(v_state, ARRAY[v_key], to_jsonb(v_bg_url), true);
        END IF;
      END IF;

    ELSIF v_key IN ('backgroundBlur', 'backgroundDarken', 'backgroundBrightness') AND jsonb_typeof(v_val) = 'number' THEN
      v_state := jsonb_set(v_state, ARRAY[v_key], to_jsonb(GREATEST(0, LEAST(200, (v_val #>> '{}')::numeric))), true);

    ELSIF v_key = 'chat' AND jsonb_typeof(v_val) = 'array' THEN
      IF jsonb_array_length(v_val) > 200 THEN
        RAISE EXCEPTION 'Chat history exceeds limit (200 max)' USING ERRCODE = '22023';
      END IF;
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', LEFT(COALESCE(NULLIF(BTRIM(elem->>'id'), ''), gen_random_uuid()::text), 64),
          'role', CASE WHEN (elem->>'role') = 'user' THEN 'user' ELSE 'ai' END,
          'text', LEFT(COALESCE(elem->>'text', ''), 1000),
          'at', GREATEST(0::bigint, public.stryven_try_parse_bigint(elem->>'at', 0))
        )
      ), '[]'::jsonb)
      INTO v_arr
      FROM jsonb_array_elements(v_val) AS elem
      WHERE jsonb_typeof(elem) = 'object';
      v_state := jsonb_set(v_state, '{chat}', v_arr, true);

    ELSIF v_key = 'friends' AND jsonb_typeof(v_val) = 'array' THEN
      IF jsonb_array_length(v_val) > 100 THEN
        RAISE EXCEPTION 'Friends list exceeds limit (100 max)' USING ERRCODE = '22023';
      END IF;
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', LEFT(COALESCE(NULLIF(BTRIM(elem->>'id'), ''), gen_random_uuid()::text), 64),
          'name', LEFT(COALESCE(NULLIF(BTRIM(elem->>'name'), ''), 'Hunter'), 24),
          'level', GREATEST(1, LEAST(500, public.stryven_try_parse_int(elem->>'level', 1))),
          'rankId', LEFT(COALESCE(NULLIF(BTRIM(elem->>'rankId'), ''), 'E'), 24),
          'streak', GREATEST(0, public.stryven_try_parse_int(elem->>'streak', 0)),
          'xp', GREATEST(0::bigint, public.stryven_try_parse_bigint(elem->>'xp', 0)),
          'auraColor', CASE WHEN (elem->>'auraColor') ~ '^#[0-9A-Fa-f]{6}$' THEN (elem->>'auraColor') ELSE '#ff7a18' END
        )
      ), '[]'::jsonb)
      INTO v_arr
      FROM jsonb_array_elements(v_val) AS elem
      WHERE jsonb_typeof(elem) = 'object';
      v_state := jsonb_set(v_state, '{friends}', v_arr, true);

    ELSIF v_key = 'searchHistory' AND jsonb_typeof(v_val) = 'array' THEN
      IF jsonb_array_length(v_val) > 50 THEN
        RAISE EXCEPTION 'Search history exceeds limit (50 max)' USING ERRCODE = '22023';
      END IF;
      SELECT COALESCE(jsonb_agg(to_jsonb(left(btrim(elem #>> '{}'), 80))), '[]'::jsonb)
      INTO v_arr
      FROM jsonb_array_elements(v_val) AS elem
      WHERE jsonb_typeof(elem) = 'string' AND btrim(elem #>> '{}') <> '';
      v_state := jsonb_set(v_state, '{searchHistory}', v_arr, true);

    ELSIF v_key = 'mainTasks' AND jsonb_typeof(v_val) = 'array' THEN
      IF jsonb_array_length(v_val) > 20 THEN
        RAISE EXCEPTION 'Main quest limit exceeded (20 max)' USING ERRCODE = '22023';
      END IF;
      v_arr := '[]'::jsonb;
      v_main_ids := ARRAY[]::text[];
      FOR v_elem IN SELECT value FROM jsonb_array_elements(v_val) LOOP
        IF jsonb_typeof(v_elem) <> 'object' THEN
          RAISE EXCEPTION 'Invalid mainTasks element' USING ERRCODE = '22023';
        END IF;
        v_tid := BTRIM(COALESCE(v_elem->>'id', ''));
        IF v_tid !~ '^[A-Za-z0-9_-]{1,64}$' THEN
          RAISE EXCEPTION 'Invalid main quest ID' USING ERRCODE = '22023';
        END IF;
        IF v_tid = ANY(v_main_ids) THEN
          RAISE EXCEPTION 'Duplicate main quest ID: %', v_tid USING ERRCODE = '22023';
        END IF;
        v_main_ids := array_append(v_main_ids, v_tid);
        v_canon_pts := public.stryven_canonical_core_task_points(v_tid);
        v_arr := v_arr || jsonb_build_array(jsonb_build_object(
          'id', v_tid,
          'label', LEFT(COALESCE(NULLIF(BTRIM(v_elem->>'label'), ''), 'Quest'), 80),
          'emoji', LEFT(COALESCE(NULLIF(BTRIM(v_elem->>'emoji'), ''), '◆'), 12),
          'points', COALESCE(v_canon_pts, LEAST(100::bigint, GREATEST(0::bigint, public.stryven_try_parse_bigint(v_elem->>'points', 50)))),
          'description', LEFT(COALESCE(v_elem->>'description', ''), 240),
          'category', CASE WHEN (v_elem->>'category') IN ('body','mind','spirit','work') THEN (v_elem->>'category') ELSE 'work' END,
          'enabled', COALESCE((v_elem->>'enabled'), 'true') <> 'false',
          'order', GREATEST(0, public.stryven_try_parse_int(v_elem->>'order', 0))
        ));
      END LOOP;
      v_state := jsonb_set(v_state, '{mainTasks}', v_arr, true);

    ELSIF v_key = 'customTasks' AND jsonb_typeof(v_val) = 'array' THEN
      IF jsonb_array_length(v_val) > 15 THEN
        RAISE EXCEPTION 'Custom quest limit exceeded (15 max)' USING ERRCODE = '22023';
      END IF;
      v_arr := '[]'::jsonb;
      v_custom_ids := ARRAY[]::text[];
      FOR v_elem IN SELECT value FROM jsonb_array_elements(v_val) LOOP
        IF jsonb_typeof(v_elem) <> 'object' THEN
          RAISE EXCEPTION 'Invalid customTasks element' USING ERRCODE = '22023';
        END IF;
        v_tid := BTRIM(COALESCE(v_elem->>'id', ''));
        IF v_tid !~ '^[A-Za-z0-9_-]{1,64}$' THEN
          RAISE EXCEPTION 'Invalid custom quest ID' USING ERRCODE = '22023';
        END IF;
        IF public.stryven_canonical_core_task_points(v_tid) IS NOT NULL THEN
          RAISE EXCEPTION 'Custom quest ID cannot reuse canonical core quest ID: %', v_tid USING ERRCODE = '22023';
        END IF;
        IF v_tid = ANY(v_custom_ids) THEN
          RAISE EXCEPTION 'Duplicate custom quest ID: %', v_tid USING ERRCODE = '22023';
        END IF;
        v_custom_ids := array_append(v_custom_ids, v_tid);
        v_arr := v_arr || jsonb_build_array(jsonb_build_object(
          'id', v_tid,
          'label', LEFT(COALESCE(NULLIF(BTRIM(v_elem->>'label'), ''), 'Custom Quest'), 80),
          'emoji', LEFT(COALESCE(NULLIF(BTRIM(v_elem->>'emoji'), ''), '✦'), 12),
          'points', LEAST(100, GREATEST(0, public.stryven_try_parse_int(v_elem->>'points', 30))),
          'createdAt', GREATEST(0::bigint, public.stryven_try_parse_bigint(v_elem->>'createdAt', 0))
        ));
      END LOOP;
      v_state := jsonb_set(v_state, '{customTasks}', v_arr, true);

    ELSIF v_key = 'equipped' AND jsonb_typeof(v_val) = 'object' THEN
      v_inv := COALESCE(v_state->'inventory', '[]'::jsonb);
      v_equipped := COALESCE(v_state->'equipped', '{}'::jsonb);
      FOR v_slot IN SELECT unnest(ARRAY['aura','weapon','title','shield','frame','background']) LOOP
        IF v_val ? v_slot THEN
          IF (v_val->v_slot) = 'null'::jsonb THEN
            v_equipped := jsonb_set(v_equipped, ARRAY[v_slot], 'null'::jsonb, true);
          ELSIF jsonb_typeof(v_val->v_slot) = 'string' THEN
            v_item_id := v_val->>v_slot;
            IF (v_slot = 'aura' AND v_item_id = 'ember') OR EXISTS (
              SELECT 1 FROM jsonb_array_elements(v_inv) AS inv
              WHERE inv->>'id' = v_item_id AND inv->>'type' = v_slot
            ) THEN
              v_equipped := jsonb_set(v_equipped, ARRAY[v_slot], to_jsonb(v_item_id), true);
            END IF;
          END IF;
        END IF;
      END LOOP;
      v_state := jsonb_set(v_state, '{equipped}', v_equipped, true);
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(v_state->'customTasks', '[]'::jsonb)) AS ct
    WHERE EXISTS (
      SELECT 1
      FROM jsonb_array_elements(COALESCE(v_state->'mainTasks', '[]'::jsonb)) AS mt
      WHERE mt->>'id' = ct->>'id'
    )
  ) THEN
    RAISE EXCEPTION 'Quest IDs cannot overlap across mainTasks and customTasks' USING ERRCODE = '22023';
  END IF;

  UPDATE public.user_state
  SET state = v_state, updated_at = now()
  WHERE user_id = v_uid
  RETURNING state INTO v_state;

  RETURN v_state;
END;
$$;

-- 11. Converge dispatch_stryven_action
CREATE OR REPLACE FUNCTION public.dispatch_stryven_action(
  p_action text,
  p_payload jsonb DEFAULT '{}'::jsonb,
  p_today_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date;
  v_today_text text;
  v_week_key text;
  v_state jsonb;
  v_epoch int := 0;
  v_ep_prefix text;
  v_profile_username text;

  v_task_id text;
  v_task_points bigint;
  v_task_enabled boolean;
  v_canonical_pts bigint;
  v_is_canonical boolean;
  v_core_today_count int;
  v_noncanon_count int;
  v_noncanon_base_xp bigint;
  v_shadow_count int;
  v_shadow_mult numeric;
  v_task_xp bigint;
  v_coin_reward bigint;
  v_custom_today_count int;
  v_custom_today_base_xp bigint;

  v_workout_type text;
  v_duration int;
  v_started_at timestamptz;
  v_ended_at timestamptz;
  v_exercises_done int;
  v_raw_meta jsonb;
  v_metadata jsonb;
  v_local_id text;
  v_ws_idem_key text;
  v_started_at_ms bigint;
  v_completed_at_ms bigint;
  v_er_arr jsonb;
  v_last_session_at timestamptz;
  v_account_created_at timestamptz;
  v_sessions_today_count int;
  v_seconds_today bigint;
  v_first_workout_today boolean;
  v_qualifies_xp boolean;
  v_session_id uuid;
  v_sessions_arr jsonb;
  v_total_workout_secs bigint;

  v_mission_id text;
  v_chapter_num int;
  v_story_xp bigint;

  v_challenge_id text;
  v_ch_xp bigint := 0;
  v_ch_cond boolean := false;
  v_enabled_main int := 0;
  v_done_main int := 0;
  v_done_custom int := 0;

  v_weekly_id text;
  v_wk_target int := 0;
  v_wk_progress bigint := 0;
  v_wk_xp bigint := 0;
  v_wk_coins bigint := 0;
  v_cutoff_date date;
  v_cutoff_ms bigint;

  v_boss_id text;
  v_boss_xp bigint := 0;
  v_boss_title text := NULL;
  v_boss_frame text := NULL;
  v_boss_badge text := NULL;
  v_boss_ok boolean := false;

  v_milestone_id text;
  v_ms_xp bigint := 0;
  v_ms_badge text := NULL;
  v_ms_aura text := NULL;
  v_ms_ok boolean := false;

  v_rank_id text;
  v_rank_req bigint := NULL;
  v_rank_items jsonb := '[]'::jsonb;

  v_snap_xp bigint;
  v_snap_streak int;
  v_snap_best_streak int;
  v_snap_workouts int;
  v_snap_minutes bigint;
  v_snap_quests int;
  v_snap_full_clear int;

  v_inv jsonb;
  v_ach jsonb;
  v_now_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;

  v_task_elem jsonb;
  v_prev_reset_date date;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    p_payload := '{}'::jsonb;
  END IF;
  IF octet_length(p_payload::text) > 65536 THEN
    RAISE EXCEPTION 'Action payload exceeds 64KB size limit' USING ERRCODE = '22023';
  END IF;

  v_today := public.stryven_resolve_today(p_today_key);

  SELECT state, COALESCE(progression_epoch, 0)
    INTO v_state, v_epoch
  FROM public.user_state
  WHERE user_id = v_uid
  FOR UPDATE;

  IF v_state IS NULL THEN
    SELECT username INTO v_profile_username FROM public.profiles WHERE id = v_uid;
    v_state := public.stryven_build_default_state(
      v_today,
      COALESCE(NULLIF(BTRIM(v_profile_username), ''), 'Hunter')
    );
    INSERT INTO public.user_state (user_id, state, progression_epoch, updated_at)
    VALUES (v_uid, v_state, 0, now())
    ON CONFLICT (user_id) DO NOTHING;
    SELECT state, COALESCE(progression_epoch, 0)
      INTO v_state, v_epoch
    FROM public.user_state
    WHERE user_id = v_uid
    FOR UPDATE;
  END IF;

  v_prev_reset_date := public.stryven_try_parse_date(v_state->>'lastDailyResetDate');
  IF v_prev_reset_date IS NOT NULL AND v_today < v_prev_reset_date AND v_prev_reset_date <= (CURRENT_DATE + 1) THEN
    v_today := v_prev_reset_date;
  END IF;
  v_today_text := to_char(v_today, 'YYYY-MM-DD');
  v_week_key := public.stryven_iso_week_key(v_today);
  v_ep_prefix := 'e' || v_epoch::text || ':';

  IF p_action <> 'reset_my_progression' THEN
    v_state := public.stryven_perform_daily_rollover(v_state, v_today);
  END IF;

  IF p_action = 'daily_reset' THEN
    NULL;

  ELSIF p_action = 'complete_core_task' THEN
    v_task_id := NULLIF(BTRIM(p_payload->>'taskId'), '');
    IF v_task_id IS NULL THEN
      RAISE EXCEPTION 'taskId required' USING ERRCODE = '22023';
    END IF;
    IF COALESCE((v_state->'coreCompleted'->>v_task_id), 'false') = 'true' THEN
      RETURN v_state;
    END IF;

    v_task_elem := NULL;
    SELECT
      elem,
      COALESCE((elem->>'enabled'), 'true') <> 'false',
      public.stryven_try_parse_bigint(elem->>'points', 0)
    INTO v_task_elem, v_task_enabled, v_task_points
    FROM jsonb_array_elements(COALESCE(v_state->'mainTasks', '[]'::jsonb)) AS elem
    WHERE elem->>'id' = v_task_id
    LIMIT 1;

    IF v_task_elem IS NULL THEN
      RAISE EXCEPTION 'Unknown core quest: %', v_task_id USING ERRCODE = '22023';
    END IF;
    IF NOT v_task_enabled THEN
      RAISE EXCEPTION 'Core quest is disabled: %', v_task_id USING ERRCODE = '42501';
    END IF;

    v_canonical_pts := public.stryven_canonical_core_task_points(v_task_id);
    v_is_canonical := (v_canonical_pts IS NOT NULL);
    IF v_is_canonical THEN
      v_task_points := v_canonical_pts;
    ELSE
      v_task_points := LEAST(100::bigint, GREATEST(0::bigint, v_task_points));
    END IF;

    SELECT
      count(*)::int,
      count(*) FILTER (WHERE COALESCE((metadata->>'is_canonical'), 'false') <> 'true')::int,
      COALESCE(SUM(COALESCE((metadata->>'base_points')::bigint, 0)) FILTER (WHERE COALESCE((metadata->>'is_canonical'), 'false') <> 'true'), 0)::bigint
    INTO v_core_today_count, v_noncanon_count, v_noncanon_base_xp
    FROM public.progression_events
    WHERE user_id = v_uid
      AND action_type = 'core_task'
      AND (
        (metadata->>'day') = v_today_text
        OR idempotency_key LIKE (v_today_text || ':%')
        OR idempotency_key LIKE ('e%:' || v_today_text || ':%')
      );

    IF v_core_today_count >= 20 THEN
      RAISE EXCEPTION 'Daily core quest limit reached' USING ERRCODE = '42501';
    END IF;
    IF NOT v_is_canonical AND (v_noncanon_count >= 13 OR (v_noncanon_base_xp + v_task_points) > 600) THEN
      RAISE EXCEPTION 'Daily non-canonical main quest XP budget reached' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta, metadata)
    VALUES (
      v_uid,
      'core_task',
      v_ep_prefix || v_today_text || ':' || v_task_id,
      0,
      0,
      0,
      jsonb_build_object('is_canonical', v_is_canonical, 'base_points', v_task_points, 'day', v_today_text, 'epoch', v_epoch)
    )
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
    IF NOT FOUND THEN
      RETURN v_state;
    END IF;

    v_shadow_count := COALESCE(jsonb_array_length(COALESCE(v_state->'shadowExtractedBossIds', '[]'::jsonb)), 0);
    v_shadow_mult := 1 + LEAST(0.15, v_shadow_count * 0.01);
    v_task_xp := LEAST(200::bigint, GREATEST(0::bigint, round(v_task_points * v_shadow_mult)::bigint));
    v_coin_reward := GREATEST(10::bigint, floor(v_task_points * 0.3)::bigint);

    v_state := jsonb_set(v_state, ARRAY['coreCompleted', v_task_id], 'true'::jsonb, true);
    v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_task_xp, v_task_xp, v_coin_reward, true, true);

    UPDATE public.progression_events
    SET xp_awarded = v_task_xp, points_awarded = v_task_xp, coins_delta = v_coin_reward
    WHERE user_id = v_uid AND action_type = 'core_task' AND idempotency_key = (v_ep_prefix || v_today_text || ':' || v_task_id);

  ELSIF p_action = 'complete_custom_task' THEN
    v_task_id := NULLIF(BTRIM(p_payload->>'taskId'), '');
    IF v_task_id IS NULL THEN
      RAISE EXCEPTION 'taskId required' USING ERRCODE = '22023';
    END IF;
    IF COALESCE((v_state->'customCompleted'->>v_task_id), 'false') = 'true' THEN
      RETURN v_state;
    END IF;

    SELECT LEAST(100::bigint, GREATEST(0::bigint, public.stryven_try_parse_bigint(elem->>'points', 0)))
      INTO v_task_points
    FROM jsonb_array_elements(COALESCE(v_state->'customTasks', '[]'::jsonb)) AS elem
    WHERE elem->>'id' = v_task_id
    LIMIT 1;

    IF v_task_points IS NULL THEN
      RAISE EXCEPTION 'Unknown custom quest: %', v_task_id USING ERRCODE = '22023';
    END IF;

    SELECT
      count(*)::int,
      COALESCE(SUM(COALESCE((metadata->>'base_points')::bigint, 0)), 0)::bigint
    INTO v_custom_today_count, v_custom_today_base_xp
    FROM public.progression_events
    WHERE user_id = v_uid
      AND action_type = 'custom_task'
      AND (
        (metadata->>'day') = v_today_text
        OR idempotency_key LIKE (v_today_text || ':%')
        OR idempotency_key LIKE ('e%:' || v_today_text || ':%')
      );

    IF v_custom_today_count >= 15 THEN
      RAISE EXCEPTION 'Daily custom quest limit reached (15/day)' USING ERRCODE = '42501';
    END IF;
    IF (v_custom_today_base_xp + v_task_points) > 600 THEN
      RAISE EXCEPTION 'Daily custom quest XP budget reached (600/day)' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta, metadata)
    VALUES (
      v_uid,
      'custom_task',
      v_ep_prefix || v_today_text || ':' || v_task_id,
      0,
      0,
      0,
      jsonb_build_object('base_points', v_task_points, 'day', v_today_text, 'epoch', v_epoch)
    )
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
    IF NOT FOUND THEN
      RETURN v_state;
    END IF;

    v_shadow_count := COALESCE(jsonb_array_length(COALESCE(v_state->'shadowExtractedBossIds', '[]'::jsonb)), 0);
    v_shadow_mult := 1 + LEAST(0.15, v_shadow_count * 0.01);
    v_task_xp := LEAST(200::bigint, GREATEST(0::bigint, floor(v_task_points * v_shadow_mult)::bigint));
    v_coin_reward := GREATEST(5::bigint, floor(v_task_points * 0.2)::bigint);

    v_state := jsonb_set(v_state, ARRAY['customCompleted', v_task_id], 'true'::jsonb, true);
    v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_task_xp, v_task_xp, v_coin_reward, true, true);

    UPDATE public.progression_events
    SET xp_awarded = v_task_xp, points_awarded = v_task_xp, coins_delta = v_coin_reward
    WHERE user_id = v_uid AND action_type = 'custom_task' AND idempotency_key = (v_ep_prefix || v_today_text || ':' || v_task_id);

  ELSIF p_action = 'save_workout_session' THEN
    IF NOT (p_payload ? 'durationSeconds') THEN
      RAISE EXCEPTION 'durationSeconds required' USING ERRCODE = '22023';
    END IF;
    v_duration := public.stryven_try_parse_int(p_payload->>'durationSeconds', -1);
    IF v_duration < 1 OR v_duration > 14400 THEN
      RAISE EXCEPTION 'durationSeconds must be between 1 and 14400' USING ERRCODE = '22023';
    END IF;

    v_workout_type := COALESCE(NULLIF(BTRIM(p_payload->>'type'), ''), 'custom');
    IF v_workout_type NOT IN ('push','pull','legs','cardio','boxing','custom') THEN
      v_workout_type := 'custom';
    END IF;

    v_raw_meta := CASE WHEN jsonb_typeof(p_payload->'metadata') = 'object' THEN p_payload->'metadata' ELSE '{}'::jsonb END;
    IF octet_length(v_raw_meta::text) > 32768 THEN
      RAISE EXCEPTION 'Workout metadata exceeds 32KB size limit' USING ERRCODE = '22023';
    END IF;

    v_started_at_ms := public.stryven_try_parse_bigint(v_raw_meta->>'startedAt', 0);
    IF v_started_at_ms > (v_now_ms + 60000) THEN
      RAISE EXCEPTION 'Workout startedAt cannot be in the future' USING ERRCODE = '22023';
    END IF;
    v_completed_at_ms := public.stryven_try_parse_bigint(v_raw_meta->>'completedAt', v_now_ms);
    IF v_completed_at_ms > (v_now_ms + 60000) THEN
      v_completed_at_ms := v_now_ms;
    END IF;

    v_er_arr := '[]'::jsonb;
    IF v_raw_meta ? 'exerciseResults' AND jsonb_typeof(v_raw_meta->'exerciseResults') = 'array' THEN
      IF jsonb_array_length(v_raw_meta->'exerciseResults') > 100 THEN
        RAISE EXCEPTION 'exerciseResults exceeds 100 items' USING ERRCODE = '22023';
      END IF;
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', LEFT(COALESCE(er->>'id', ''), 64),
          'name', LEFT(COALESCE(er->>'name', ''), 80),
          'sets', GREATEST(1, LEAST(50, public.stryven_try_parse_int(er->>'sets', 1))),
          'reps', LEFT(COALESCE(er->>'reps', ''), 24),
          'completedSets', GREATEST(0, LEAST(50, public.stryven_try_parse_int(er->>'completedSets', 0))),
          'actualReps', LEFT(COALESCE(er->>'actualReps', ''), 16),
          'done', COALESCE((er->>'done'), 'false') = 'true'
        )
      ), '[]'::jsonb)
      INTO v_er_arr
      FROM jsonb_array_elements(v_raw_meta->'exerciseResults') AS er
      WHERE jsonb_typeof(er) = 'object';
    END IF;

    v_local_id := NULLIF(LEFT(BTRIM(COALESCE(v_raw_meta->>'localId', '')), 80), '');
    v_metadata := jsonb_build_object(
      'localId', v_local_id,
      'dayId', NULLIF(LEFT(BTRIM(COALESCE(v_raw_meta->>'dayId', '')), 40), ''),
      'dayName', NULLIF(LEFT(BTRIM(COALESCE(v_raw_meta->>'dayName', '')), 80), ''),
      'startedAt', CASE WHEN v_started_at_ms > 0 THEN to_jsonb(v_started_at_ms) ELSE 'null'::jsonb END,
      'completedAt', v_completed_at_ms,
      'totalExercises', GREATEST(0, LEAST(100, public.stryven_try_parse_int(v_raw_meta->>'totalExercises', 0))),
      'exerciseResults', v_er_arr
    );

    IF v_local_id IS NOT NULL THEN
      v_ws_idem_key := v_ep_prefix || 'ws:' || v_local_id;
      IF EXISTS (
        SELECT 1 FROM public.progression_events
        WHERE user_id = v_uid AND action_type = 'workout_session_log' AND idempotency_key = v_ws_idem_key
      ) THEN
        RETURN v_state;
      END IF;
    ELSE
      v_ws_idem_key := v_ep_prefix || 'ws:' || gen_random_uuid()::text;
    END IF;

    SELECT MAX(logged_at), count(*)::int, COALESCE(SUM(dur), 0)::bigint
      INTO v_last_session_at, v_sessions_today_count, v_seconds_today
    FROM (
      SELECT
        pe.created_at AS logged_at,
        GREATEST(0, public.stryven_try_parse_int(pe.metadata->>'duration_seconds', 0)) AS dur
      FROM public.progression_events AS pe
      WHERE pe.user_id = v_uid
        AND pe.action_type = 'workout_session_log'
        AND pe.created_at >= (now() - interval '24 hours')
      UNION ALL
      SELECT
        ws.completed_at AS logged_at,
        GREATEST(0, ws.duration_seconds) AS dur
      FROM public.workout_sessions AS ws
      WHERE ws.user_id = v_uid
        AND ws.completed_at >= (now() - interval '24 hours')
        AND NOT EXISTS (
          SELECT 1
          FROM public.progression_events AS pe2
          WHERE pe2.user_id = v_uid
            AND pe2.action_type = 'workout_session_log'
            AND (pe2.metadata->>'session_id') = ws.id::text
        )
    ) AS recent_ws;

    IF v_sessions_today_count >= 5 THEN
      RAISE EXCEPTION 'Daily workout session limit reached (5/day)' USING ERRCODE = '42501';
    END IF;
    IF (v_seconds_today + v_duration) > 14400 THEN
      RAISE EXCEPTION 'Daily logged training duration limit exceeded (4h/day)' USING ERRCODE = '42501';
    END IF;

    IF v_last_session_at IS NOT NULL THEN
      IF extract(epoch FROM (now() - v_last_session_at)) < GREATEST(10, CASE WHEN v_duration >= 30 THEN (v_duration - 5) ELSE 10 END) THEN
        RAISE EXCEPTION 'Workout duration exceeds elapsed time since previous session' USING ERRCODE = '42501';
      END IF;
    ELSE
      SELECT u.created_at INTO v_account_created_at FROM auth.users AS u WHERE u.id = v_uid;
      IF v_duration >= 30 AND extract(epoch FROM (now() - COALESCE(v_account_created_at, now()))) < (v_duration - 5) THEN
        RAISE EXCEPTION 'First workout duration exceeds elapsed account age' USING ERRCODE = '42501';
      END IF;
    END IF;

    v_ended_at := now();
    v_started_at := v_ended_at - make_interval(secs => v_duration);

    SELECT count(*)::int INTO v_exercises_done
    FROM jsonb_array_elements(v_er_arr) AS er
    WHERE COALESCE((er->>'done'), 'false') = 'true';

    INSERT INTO public.workout_sessions (user_id, workout_type, duration_seconds, started_at, ended_at, completed_at, exercises_completed, metadata)
    VALUES (v_uid, v_workout_type, v_duration, v_started_at, v_ended_at, v_ended_at, v_exercises_done, v_metadata)
    RETURNING id INTO v_session_id;

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta, metadata)
    VALUES (
      v_uid,
      'workout_session_log',
      v_ws_idem_key,
      0,
      0,
      0,
      jsonb_build_object('session_id', v_session_id, 'duration_seconds', v_duration, 'workout_type', v_workout_type, 'epoch', v_epoch)
    )
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;

    SELECT
      COALESCE(jsonb_agg(jsonb_build_object(
        'id', ws.id::text,
        'type', ws.workout_type,
        'durationSeconds', ws.duration_seconds,
        'completedAt', floor(extract(epoch FROM ws.completed_at) * 1000)::bigint
      ) ORDER BY ws.completed_at DESC), '[]'::jsonb),
      COALESCE(SUM(ws.duration_seconds), 0)::bigint
    INTO v_sessions_arr, v_total_workout_secs
    FROM (SELECT id, workout_type, duration_seconds, completed_at FROM public.workout_sessions WHERE user_id = v_uid ORDER BY completed_at DESC LIMIT 500) AS ws;

    v_first_workout_today := ((v_state->>'lastWorkoutDate') IS DISTINCT FROM v_today_text OR public.stryven_try_parse_int(v_state->>'workoutsCompletedToday', 0) = 0);
    v_qualifies_xp := (v_first_workout_today AND v_duration >= 30);

    v_state := jsonb_set(v_state, '{workoutSessions}', v_sessions_arr, true);
    v_state := jsonb_set(v_state, '{totalWorkoutSeconds}', to_jsonb(v_total_workout_secs), true);
    v_state := jsonb_set(v_state, '{workoutsCompletedToday}', to_jsonb(CASE WHEN (v_state->>'lastWorkoutDate') = v_today_text THEN public.stryven_try_parse_int(v_state->>'workoutsCompletedToday', 0) + 1 ELSE 1 END), true);
    v_state := jsonb_set(v_state, '{lastWorkoutDate}', to_jsonb(v_today_text), true);

    IF v_qualifies_xp THEN
      INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta, metadata)
      VALUES (v_uid, 'workout_daily_xp', v_ep_prefix || v_today_text, 150, 150, 0, jsonb_build_object('session_id', v_session_id, 'epoch', v_epoch))
      ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
      IF FOUND THEN
        v_state := public.stryven_apply_reward_and_streak(v_state, v_today, 150, 150, 0, true, true);
      ELSE
        v_state := public.stryven_apply_reward_and_streak(v_state, v_today, 0, 0, 0, false, true);
      END IF;
    ELSE
      v_state := public.stryven_apply_reward_and_streak(v_state, v_today, 0, 0, 0, false, true);
    END IF;

  ELSIF p_action = 'complete_story_mission' THEN
    v_mission_id := NULLIF(BTRIM(p_payload->>'missionId'), '');
    IF v_mission_id IS NULL OR v_mission_id !~ '^ch(0[1-9]|[12][0-9]|30)_m04$' THEN
      RAISE EXCEPTION 'Invalid story workout missionId' USING ERRCODE = '22023';
    END IF;
    IF COALESCE((v_state->'storyCompletedMissions'->>v_mission_id), 'false') = 'true' THEN
      RETURN v_state;
    END IF;
    IF public.stryven_try_parse_int(v_state->>'workoutsCompletedToday', 0) < 1 THEN
      RAISE EXCEPTION 'Story workout mission requires a completed workout today' USING ERRCODE = '42501';
    END IF;

    v_chapter_num := substring(v_mission_id FROM '^ch(\d{2})_')::int;
    IF v_chapter_num > LEAST(30, public.stryven_try_parse_int(v_state->>'storyChapter', 0) + 1) THEN
      RAISE EXCEPTION 'Story chapter not yet unlocked' USING ERRCODE = '42501';
    END IF;
    v_story_xp := LEAST(200::bigint, 175::bigint + (v_chapter_num * 18)::bigint);

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta)
    VALUES (v_uid, 'story_mission', v_ep_prefix || v_mission_id, v_story_xp, 0, 0)
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
    IF NOT FOUND THEN
      RETURN v_state;
    END IF;

    v_state := jsonb_set(v_state, ARRAY['storyCompletedMissions', v_mission_id], 'true'::jsonb, true);
    v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_story_xp, 0, 0, true, false);

  ELSIF p_action = 'claim_daily_challenge' THEN
    v_challenge_id := NULLIF(BTRIM(p_payload->>'challengeId'), '');
    IF v_challenge_id IS NULL THEN
      RAISE EXCEPTION 'challengeId required' USING ERRCODE = '22023';
    END IF;
    IF COALESCE((v_state->'dailyChallengeCompleted'->>v_challenge_id), 'false') = 'true' THEN
      RETURN v_state;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(v_state->'dailyChallengeIds', '[]'::jsonb)) AS cid WHERE cid = v_challenge_id) THEN
      RAISE EXCEPTION 'Challenge is not active today' USING ERRCODE = '42501';
    END IF;

    SELECT
      count(*) FILTER (WHERE COALESCE((t->>'enabled'), 'true') <> 'false'),
      count(*) FILTER (WHERE COALESCE((t->>'enabled'), 'true') <> 'false' AND COALESCE((v_state->'coreCompleted'->>(t->>'id')), 'false') = 'true')
    INTO v_enabled_main, v_done_main
    FROM jsonb_array_elements(COALESCE(v_state->'mainTasks', '[]'::jsonb)) AS t;

    SELECT count(*) INTO v_done_custom
    FROM jsonb_each(COALESCE(v_state->'customCompleted', '{}'::jsonb)) AS c(k, v)
    WHERE c.v = 'true'::jsonb;

    IF v_challenge_id = 'all_main' THEN
      v_ch_xp := 150; v_ch_cond := (v_enabled_main > 0 AND v_done_main >= v_enabled_main);
    ELSIF v_challenge_id = 'workout_done' THEN
      v_ch_xp := 120; v_ch_cond := (public.stryven_try_parse_int(v_state->>'workoutsCompletedToday', 0) > 0);
    ELSIF v_challenge_id = 'drink_water' THEN
      v_ch_xp := 60; v_ch_cond := (COALESCE((v_state->'coreCompleted'->>'water'), 'false') = 'true');
    ELSIF v_challenge_id = 'read_20' THEN
      v_ch_xp := 80; v_ch_cond := (COALESCE((v_state->'coreCompleted'->>'read_quran'), 'false') = 'true');
    ELSIF v_challenge_id = 'three_quests' THEN
      v_ch_xp := 100; v_ch_cond := ((v_done_main + v_done_custom) >= 3);
    ELSE
      RAISE EXCEPTION 'Unknown daily challenge' USING ERRCODE = '22023';
    END IF;

    IF NOT v_ch_cond THEN
      RAISE EXCEPTION 'Daily challenge requirements not yet met' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta)
    VALUES (v_uid, 'daily_challenge', v_ep_prefix || v_today_text || ':' || v_challenge_id, v_ch_xp, 0, 25)
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
    IF NOT FOUND THEN
      RETURN v_state;
    END IF;

    v_state := jsonb_set(v_state, ARRAY['dailyChallengeCompleted', v_challenge_id], 'true'::jsonb, true);
    v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_ch_xp, 0, 25, true, false);

  ELSIF p_action = 'claim_weekly_mission' THEN
    v_weekly_id := NULLIF(BTRIM(p_payload->>'missionId'), '');
    IF v_weekly_id IS NULL THEN
      RAISE EXCEPTION 'missionId required' USING ERRCODE = '22023';
    END IF;
    IF (v_state->>'weeklyMissionWeek') IS DISTINCT FROM v_week_key OR COALESCE((v_state->'weeklyMissionCompleted'->>v_weekly_id), 'false') = 'true' THEN
      RETURN v_state;
    END IF;

    v_cutoff_date := v_today - 6;
    v_cutoff_ms := v_now_ms - (7::bigint * 86400000::bigint);

    IF v_weekly_id = 'weekly_training_3' THEN
      v_wk_target := 3; v_wk_xp := 250; v_wk_coins := 150;
      SELECT count(*) INTO v_wk_progress FROM jsonb_array_elements(COALESCE(v_state->'workoutSessions', '[]'::jsonb)) AS ws
      WHERE public.stryven_try_parse_bigint(ws->>'completedAt', 0) BETWEEN v_cutoff_ms AND v_now_ms;
    ELSIF v_weekly_id = 'weekly_missions_20' THEN
      v_wk_target := 20; v_wk_xp := 250; v_wk_coins := 100;
      SELECT COALESCE(SUM(
        COALESCE((SELECT count(*) FROM jsonb_each(COALESCE(h->'coreCompleted', '{}'::jsonb)) AS e(k, v) WHERE e.v = 'true'::jsonb), 0)
        + COALESCE((SELECT count(*) FROM jsonb_each(COALESCE(h->'customCompleted', '{}'::jsonb)) AS e(k, v) WHERE e.v = 'true'::jsonb), 0)
      ), 0) INTO v_wk_progress
      FROM jsonb_array_elements(COALESCE(v_state->'history', '[]'::jsonb)) AS h
      WHERE public.stryven_try_parse_date(h->>'date') BETWEEN v_cutoff_date AND v_today;
    ELSIF v_weekly_id = 'weekly_clear_3' THEN
      v_wk_target := 3; v_wk_xp := 300; v_wk_coins := 200;
      SELECT count(*) INTO v_wk_progress
      FROM jsonb_array_elements(COALESCE(v_state->'history', '[]'::jsonb)) AS h
      WHERE public.stryven_try_parse_date(h->>'date') BETWEEN v_cutoff_date AND v_today AND COALESCE((h->>'allMainDone'), 'false') = 'true';
    ELSIF v_weekly_id = 'weekly_streak_5' THEN
      v_wk_target := 5; v_wk_xp := 200; v_wk_coins := 100;
      v_wk_progress := GREATEST(0, public.stryven_try_parse_int(v_state->>'streak', 0));
    ELSIF v_weekly_id = 'weekly_xp_1500' THEN
      v_wk_target := 1500; v_wk_xp := 200; v_wk_coins := 150;
      SELECT COALESCE(SUM(GREATEST(0::bigint, public.stryven_try_parse_bigint(h->>'xpGained', 0))), 0) INTO v_wk_progress
      FROM jsonb_array_elements(COALESCE(v_state->'history', '[]'::jsonb)) AS h
      WHERE public.stryven_try_parse_date(h->>'date') BETWEEN v_cutoff_date AND v_today;
    ELSE
      RAISE EXCEPTION 'Unknown weekly mission' USING ERRCODE = '22023';
    END IF;

    IF v_wk_progress < v_wk_target THEN
      RAISE EXCEPTION 'Weekly mission target not yet reached' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta)
    VALUES (v_uid, 'weekly_mission', v_ep_prefix || v_week_key || ':' || v_weekly_id, v_wk_xp, 0, v_wk_coins)
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
    IF NOT FOUND THEN
      RETURN v_state;
    END IF;

    v_state := jsonb_set(v_state, ARRAY['weeklyMissionCompleted', v_weekly_id], 'true'::jsonb, true);
    v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_wk_xp, 0, v_wk_coins, true, false);

  ELSIF p_action IN ('claim_boss_challenge', 'claim_milestone') THEN
    v_snap_xp := GREATEST(0::bigint, public.stryven_try_parse_bigint(v_state->>'xp', 0));
    v_snap_streak := GREATEST(0, public.stryven_try_parse_int(v_state->>'streak', 0));
    v_snap_best_streak := GREATEST(v_snap_streak, public.stryven_try_parse_int(v_state->>'bestStreak', 0));
    v_snap_workouts := COALESCE(jsonb_array_length(COALESCE(v_state->'workoutSessions', '[]'::jsonb)), 0);
    v_snap_minutes := floor(GREATEST(0::bigint, public.stryven_try_parse_bigint(v_state->>'totalWorkoutSeconds', 0)) / 60)::bigint;
    v_snap_quests := public.stryven_count_total_quests(v_state, v_today_text);
    SELECT count(*)::int INTO v_snap_full_clear
    FROM jsonb_array_elements(COALESCE(v_state->'history', '[]'::jsonb)) AS h
    WHERE COALESCE((h->>'allMainDone'), 'false') = 'true';

    v_inv := COALESCE(v_state->'inventory', '[]'::jsonb);
    v_ach := COALESCE(v_state->'achievements', '[]'::jsonb);

    IF p_action = 'claim_boss_challenge' THEN
      v_boss_id := NULLIF(BTRIM(p_payload->>'bossId'), '');
      IF v_boss_id IS NULL THEN RAISE EXCEPTION 'bossId required' USING ERRCODE = '22023'; END IF;
      IF COALESCE((v_state->'bossDefeated'->>v_boss_id), 'false') = 'true' THEN RETURN v_state; END IF;

      IF v_boss_id = 'boss_iron_vanguard' THEN
        v_boss_xp := 400; v_boss_title := 'iron_will'; v_boss_frame := 'shadow_frame'; v_boss_badge := 'first_dungeon';
        v_boss_ok := (v_snap_workouts >= 3 AND v_snap_minutes >= 60 AND v_snap_xp >= 1000);
      ELSIF v_boss_id = 'boss_unbroken_week' THEN
        v_boss_xp := 650; v_boss_title := 'gate_explorer'; v_boss_frame := 'crimson_frame'; v_boss_badge := 'week_streak';
        v_boss_ok := (v_snap_best_streak >= 7 AND v_snap_full_clear >= 3 AND v_snap_quests >= 25);
      ELSIF v_boss_id = 'boss_endurance_engine' THEN
        v_boss_xp := 1000; v_boss_title := 'elite_hunter'; v_boss_frame := 'frost_frame';
        v_boss_ok := (v_snap_workouts >= 15 AND v_snap_minutes >= 300 AND v_snap_xp >= 4000);
      ELSIF v_boss_id = 'boss_momentum_architect' THEN
        v_boss_xp := 1400; v_boss_title := 'shadow_walker'; v_boss_frame := 'golden_frame'; v_boss_badge := 'perfect_day';
        v_boss_ok := (v_snap_quests >= 100 AND v_snap_full_clear >= 10);
      ELSIF v_boss_id = 'boss_obsidian_monolith' THEN
        v_boss_xp := 2200; v_boss_title := 'the_unbreakable'; v_boss_frame := 'eclipse_frame'; v_boss_badge := 'month_streak';
        v_boss_ok := (v_snap_best_streak >= 30 AND v_snap_workouts >= 20 AND v_snap_xp >= 12000);
      ELSIF v_boss_id = 'boss_apex_sovereign' THEN
        v_boss_xp := 3500; v_boss_title := 'shadow_monarch'; v_boss_frame := 'monarch_frame'; v_boss_badge := 'boss_slayer';
        v_boss_ok := (v_snap_xp >= 30000 AND v_snap_workouts >= 40 AND v_snap_quests >= 300);
      ELSE
        RAISE EXCEPTION 'Unknown boss challenge' USING ERRCODE = '22023';
      END IF;

      IF NOT v_boss_ok THEN
        RAISE EXCEPTION 'Boss challenge requirements not yet met' USING ERRCODE = '42501';
      END IF;

      INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta)
      VALUES (v_uid, 'boss_challenge', v_ep_prefix || v_boss_id, v_boss_xp, v_boss_xp, 0)
      ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
      IF NOT FOUND THEN RETURN v_state; END IF;

      IF v_boss_title IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_inv) i WHERE i->>'type' = 'title' AND i->>'id' = v_boss_title) THEN
        v_inv := v_inv || jsonb_build_array(jsonb_build_object('id', v_boss_title, 'type', 'title', 'obtainedAt', v_now_ms, 'favorite', false));
      END IF;
      IF v_boss_frame IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_inv) i WHERE i->>'type' = 'frame' AND i->>'id' = v_boss_frame) THEN
        v_inv := v_inv || jsonb_build_array(jsonb_build_object('id', v_boss_frame, 'type', 'frame', 'obtainedAt', v_now_ms, 'favorite', false));
      END IF;
      IF v_boss_badge IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_inv) i WHERE i->>'type' = 'badge' AND i->>'id' = v_boss_badge) THEN
          v_inv := v_inv || jsonb_build_array(jsonb_build_object('id', v_boss_badge, 'type', 'badge', 'obtainedAt', v_now_ms, 'favorite', false));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_ach) a WHERE a->>'id' = v_boss_badge) THEN
          v_ach := v_ach || jsonb_build_array(jsonb_build_object('id', v_boss_badge, 'unlockedAt', v_now_ms));
        END IF;
      END IF;

      v_state := jsonb_set(v_state, ARRAY['bossDefeated', v_boss_id], 'true'::jsonb, true);
      v_state := jsonb_set(v_state, '{inventory}', v_inv, true);
      v_state := jsonb_set(v_state, '{achievements}', v_ach, true);
      v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_boss_xp, v_boss_xp, 0, true, false);

    ELSE
      v_milestone_id := NULLIF(BTRIM(p_payload->>'milestoneId'), '');
      IF v_milestone_id IS NULL THEN RAISE EXCEPTION 'milestoneId required' USING ERRCODE = '22023'; END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(v_state->'milestoneClaimed', '[]'::jsonb)) m WHERE m = v_milestone_id) THEN
        RETURN v_state;
      END IF;

      IF v_milestone_id = 'tasks_10' THEN v_ms_xp := 80; v_ms_badge := 'first_steps'; v_ms_ok := (v_snap_quests >= 10);
      ELSIF v_milestone_id = 'tasks_100' THEN v_ms_xp := 250; v_ms_ok := (v_snap_quests >= 100);
      ELSIF v_milestone_id = 'tasks_1000' THEN v_ms_xp := 2000; v_ms_ok := (v_snap_quests >= 1000);
      ELSIF v_milestone_id = 'streak_7' THEN v_ms_xp := 200; v_ms_badge := 'week_streak'; v_ms_ok := (v_snap_best_streak >= 7);
      ELSIF v_milestone_id = 'streak_30' THEN v_ms_xp := 600; v_ms_badge := 'month_streak'; v_ms_ok := (v_snap_best_streak >= 30);
      ELSIF v_milestone_id = 'streak_100' THEN v_ms_xp := 2000; v_ms_ok := (v_snap_best_streak >= 100);
      ELSIF v_milestone_id = 'workouts_5' THEN v_ms_xp := 200; v_ms_ok := (v_snap_workouts >= 5);
      ELSIF v_milestone_id = 'workouts_25' THEN v_ms_xp := 750; v_ms_ok := (v_snap_workouts >= 25);
      ELSIF v_milestone_id = 'workouts_50' THEN v_ms_xp := 1800; v_ms_ok := (v_snap_workouts >= 50);
      ELSIF v_milestone_id = 'xp_10000' THEN v_ms_xp := 500; v_ms_ok := (v_snap_xp >= 10000);
      ELSIF v_milestone_id = 'xp_100000' THEN v_ms_xp := 2000; v_ms_ok := (v_snap_xp >= 100000);
      ELSIF v_milestone_id = 'xp_1000000' THEN v_ms_xp := 5000; v_ms_aura := 'cosmic'; v_ms_ok := (v_snap_xp >= 1000000);
      ELSE RAISE EXCEPTION 'Unknown milestone' USING ERRCODE = '22023';
      END IF;

      IF NOT v_ms_ok THEN
        RAISE EXCEPTION 'Milestone threshold not yet met' USING ERRCODE = '42501';
      END IF;

      INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta)
      VALUES (v_uid, 'milestone', v_ep_prefix || v_milestone_id, v_ms_xp, 0, 0)
      ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
      IF NOT FOUND THEN RETURN v_state; END IF;

      IF v_ms_badge IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_inv) i WHERE i->>'type' = 'badge' AND i->>'id' = v_ms_badge) THEN
        v_inv := v_inv || jsonb_build_array(jsonb_build_object('id', v_ms_badge, 'type', 'badge', 'obtainedAt', v_now_ms, 'favorite', false));
      END IF;
      IF v_ms_aura IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_inv) i WHERE i->>'type' = 'aura' AND i->>'id' = v_ms_aura) THEN
        v_inv := v_inv || jsonb_build_array(jsonb_build_object('id', v_ms_aura, 'type', 'aura', 'obtainedAt', v_now_ms, 'favorite', false));
      END IF;

      v_state := jsonb_set(v_state, '{inventory}', v_inv, true);
      v_state := jsonb_set(v_state, '{milestoneClaimed}', COALESCE(v_state->'milestoneClaimed', '[]'::jsonb) || to_jsonb(v_milestone_id), true);
      v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_ms_xp, 0, 0, true, false);
    END IF;

  ELSIF p_action = 'claim_rank_reward' THEN
    v_rank_id := NULLIF(BTRIM(p_payload->>'rankId'), '');
    IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(v_state->'rankRewardsClaimed', '[]'::jsonb)) r WHERE r = v_rank_id) THEN
      RETURN v_state;
    END IF;
    CASE v_rank_id
      WHEN 'E' THEN v_rank_req := 0; v_rank_items := '[{"type":"aura","id":"stone"},{"type":"title","id":"rookie"}]'::jsonb;
      WHEN 'F' THEN v_rank_req := 400; v_rank_items := '[{"type":"aura","id":"mist"},{"type":"shield","id":"guardian_shield"}]'::jsonb;
      WHEN 'D' THEN v_rank_req := 1200; v_rank_items := '[{"type":"aura","id":"bronze"},{"type":"title","id":"wanderer"}]'::jsonb;
      WHEN 'C' THEN v_rank_req := 2400; v_rank_items := '[{"type":"aura","id":"frost"},{"type":"weapon","id":"iron_sword"}]'::jsonb;
      WHEN 'B' THEN v_rank_req := 4000; v_rank_items := '[{"type":"aura","id":"storm"},{"type":"title","id":"elite_hunter"}]'::jsonb;
      WHEN 'A' THEN v_rank_req := 6000; v_rank_items := '[{"type":"aura","id":"solar"},{"type":"shield","id":"shadow_aegis"}]'::jsonb;
      WHEN 'S' THEN v_rank_req := 8500; v_rank_items := '[{"type":"aura","id":"crimson"},{"type":"title","id":"demon_hunter"}]'::jsonb;
      WHEN 'SS' THEN v_rank_req := 11500; v_rank_items := '[{"type":"aura","id":"azure"},{"type":"weapon","id":"storm_spear"}]'::jsonb;
      WHEN 'SS_DARK' THEN v_rank_req := 15000; v_rank_items := '[{"type":"aura","id":"phantom"},{"type":"weapon","id":"shadow_bow"}]'::jsonb;
      WHEN 'SS_SHADOW_DARK' THEN v_rank_req := 19000; v_rank_items := '[{"type":"aura","id":"void"},{"type":"weapon","id":"abyss_greatsword"}]'::jsonb;
      WHEN 'SHADOW_HUNTER' THEN v_rank_req := 23500; v_rank_items := '[{"type":"aura","id":"void"},{"type":"weapon","id":"void_blade"}]'::jsonb;
      WHEN 'SHADOW_MONARCH' THEN v_rank_req := 28500; v_rank_items := '[{"type":"aura","id":"genesis"},{"type":"weapon","id":"monarchs_blade"}]'::jsonb;
      WHEN 'ELITE_SLAYER' THEN v_rank_req := 34000; v_rank_items := '[{"type":"aura","id":"inferno"},{"type":"weapon","id":"dragon_slayer"}]'::jsonb;
      WHEN 'NIGHTMARE_BRINGER' THEN v_rank_req := 40000; v_rank_items := '[{"type":"aura","id":"blood_moon"},{"type":"weapon","id":"nightmare_spear"}]'::jsonb;
      WHEN 'DOOM_BRINGER' THEN v_rank_req := 46500; v_rank_items := '[{"type":"aura","id":"ragnarok"},{"type":"weapon","id":"ragnarok_axe"}]'::jsonb;
      WHEN 'EXECUTIONER' THEN v_rank_req := 53500; v_rank_items := '[{"type":"aura","id":"dragon"},{"type":"weapon","id":"dragon_kings_spear"}]'::jsonb;
      WHEN 'MYTHIC_ONE' THEN v_rank_req := 60500; v_rank_items := '[{"type":"aura","id":"celestial"},{"type":"weapon","id":"infinity_blade"}]'::jsonb;
      WHEN 'IMMORTAL_WARRIOR' THEN v_rank_req := 65500; v_rank_items := '[{"type":"aura","id":"divine"},{"type":"weapon","id":"eternal_blade"}]'::jsonb;
      WHEN 'SHADOW_KING' THEN v_rank_req := 70500; v_rank_items := '[{"type":"aura","id":"eclipse"},{"type":"weapon","id":"crimson_eclipse"}]'::jsonb;
      WHEN 'SYSTEM_OVERLORD' THEN v_rank_req := 75000; v_rank_items := '[{"type":"aura","id":"ascended_shadow"},{"type":"weapon","id":"last_monarch_blade"}]'::jsonb;
      ELSE RAISE EXCEPTION 'Unknown rankId' USING ERRCODE = '22023';
    END CASE;

    IF public.stryven_try_parse_bigint(v_state->>'xp', 0) < v_rank_req THEN
      RAISE EXCEPTION 'Rank XP threshold not met' USING ERRCODE = '42501';
    END IF;

    v_inv := COALESCE(v_state->'inventory', '[]'::jsonb);
    FOR v_task_elem IN SELECT value FROM jsonb_array_elements(v_rank_items) LOOP
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_inv) i WHERE i->>'type' = v_task_elem->>'type' AND i->>'id' = v_task_elem->>'id') THEN
        v_inv := v_inv || jsonb_build_array(jsonb_build_object('id', v_task_elem->>'id', 'type', v_task_elem->>'type', 'obtainedAt', v_now_ms, 'favorite', false));
      END IF;
    END LOOP;

    v_state := jsonb_set(v_state, '{inventory}', v_inv, true);
    v_state := jsonb_set(v_state, '{rankRewardsClaimed}', COALESCE(v_state->'rankRewardsClaimed', '[]'::jsonb) || to_jsonb(v_rank_id), true);

  ELSIF p_action = 'reset_my_progression' THEN
    v_epoch := v_epoch + 1;
    v_state := public.stryven_build_default_state(v_today, COALESCE(v_state->>'username', 'Hunter'))
      || jsonb_build_object(
        'username', COALESCE(v_state->'username', '"Hunter"'::jsonb),
        'avatar', COALESCE(v_state->'avatar', '"🐺"'::jsonb),
        'avatarColor', COALESCE(v_state->'avatarColor', '"#7c3aed"'::jsonb),
        'bannerColor', COALESCE(v_state->'bannerColor', '"#1e1b4b"'::jsonb),
        'nameColor', COALESCE(v_state->'nameColor', '""'::jsonb),
        'theme', COALESCE(v_state->'theme', '"void"'::jsonb),
        'soundEnabled', COALESCE(v_state->'soundEnabled', 'true'::jsonb),
        'customBackground', COALESCE(v_state->'customBackground', 'null'::jsonb),
        'backgroundVideo', COALESCE(v_state->'backgroundVideo', 'null'::jsonb),
        'backgroundType', COALESCE(v_state->'backgroundType', '"default"'::jsonb),
        'backgroundBlur', COALESCE(v_state->'backgroundBlur', '0'::jsonb),
        'backgroundDarken', COALESCE(v_state->'backgroundDarken', '40'::jsonb),
        'backgroundBrightness', COALESCE(v_state->'backgroundBrightness', '100'::jsonb),
        'selectedBackgroundId', COALESCE(v_state->'selectedBackgroundId', 'null'::jsonb),
        'notifications', COALESCE(v_state->'notifications', '{}'::jsonb),
        'accessibility', COALESCE(v_state->'accessibility', '{}'::jsonb),
        'privacy', COALESCE(v_state->'privacy', '{"showOnLeaderboard":true}'::jsonb)
      );
    DELETE FROM public.workout_sessions WHERE user_id = v_uid;
    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta, metadata)
    VALUES (v_uid, 'progression_reset', 'reset:' || v_epoch::text || ':' || v_now_ms::text, 0, 0, 0, jsonb_build_object('epoch', v_epoch))
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;

  ELSE
    RAISE EXCEPTION 'Unsupported progression action: %', COALESCE(p_action, '<null>') USING ERRCODE = '22023';
  END IF;

  UPDATE public.user_state
  SET state = v_state, progression_epoch = v_epoch, updated_at = now()
  WHERE user_id = v_uid
  RETURNING state INTO v_state;

  RETURN v_state;
END;
$$;

-- 12. Re-revoke execute privileges on all internal helpers
REVOKE ALL ON FUNCTION public.stryven_level_from_xp(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_iso_week_key(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_date(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_bigint(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_int(text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_build_default_state(date, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_resolve_today(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_count_total_quests(jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_perform_daily_rollover(jsonb, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_apply_reward_and_streak(jsonb, date, bigint, bigint, bigint, boolean, boolean) FROM PUBLIC, anon, authenticated;

-- 13. Ensure only the 4 client RPCs are executable by authenticated callers
REVOKE ALL ON FUNCTION public.sync_my_leaderboard_entry(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_my_leaderboard_entry(text) TO authenticated;

REVOKE ALL ON FUNCTION public.hide_my_leaderboard_entry() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_my_leaderboard_entry() TO authenticated;

REVOKE ALL ON FUNCTION public.save_user_preferences(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_user_preferences(jsonb, text) TO authenticated;

REVOKE ALL ON FUNCTION public.dispatch_stryven_action(text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_stryven_action(text, jsonb, text) TO authenticated;
