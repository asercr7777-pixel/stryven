-- Restore server-authoritative progression protection. Additive and non-destructive.
-- Existing account state and workout history are not modified.
-- 1. Canonical level curve helper (matches src/store/defaults.ts: floor(100 * level^1.45)).
CREATE OR REPLACE FUNCTION public.stryven_level_from_xp(p_xp bigint)
RETURNS int
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_xp bigint := GREATEST(0::bigint, COALESCE(p_xp, 0));
  v_level int := 1;
  v_acc bigint := 0;
  v_needed bigint;
BEGIN
  WHILE v_level < 500 LOOP
    v_needed := floor(100 * power(v_level::numeric, 1.45))::bigint;
    EXIT WHEN v_xp < (v_acc + v_needed);
    v_acc := v_acc + v_needed;
    v_level := v_level + 1;
  END LOOP;
  RETURN v_level;
END;
$$;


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

    -- Brand-new accounts start with at most 1 day of progression.
    IF v_new_xp > c_daily_cap THEN
      RAISE EXCEPTION 'Initial account xp exceeds single-day ceiling' USING ERRCODE = '42501';
    END IF;
    IF v_new_streak > 1 THEN
      RAISE EXCEPTION 'Initial account streak cannot exceed 1' USING ERRCODE = '42501';
    END IF;
    v_new_best_streak := GREATEST(v_new_streak, LEAST(v_new_best_streak, 1));
  ELSE
    -- UPDATE: validate progression deltas strictly relative to existing OLD state, preserving untouched legacy rows.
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

      -- Prevent rolling lastDailyResetDate backward to bypass dailyXp cap.
      IF v_old_reset_date IS NOT NULL AND v_new_reset_date IS NOT NULL AND v_new_reset_date < v_old_reset_date THEN
        IF v_xp_delta > 0 OR v_points_delta > 0 THEN
          RAISE EXCEPTION 'Cannot backdate lastDailyResetDate while gaining XP' USING ERRCODE = '42501';
        END IF;
      END IF;

      IF v_xp_delta > 0 OR v_points_delta > 0 THEN
        IF v_new_reset_date IS NOT DISTINCT FROM v_old_reset_date THEN
          -- Same calendar reset day: gain cannot exceed remaining daily cap, and dailyXp must advance in lockstep.
          v_max_gain := GREATEST(0::bigint, c_daily_cap - v_old_daily_xp);
          IF v_xp_delta > v_max_gain OR v_points_delta > v_max_gain THEN
            RAISE EXCEPTION 'Daily XP cap exceeded (% remaining today)', v_max_gain USING ERRCODE = '42501';
          END IF;
          IF v_xp_delta > 0 AND v_new_daily_xp < (v_old_daily_xp + v_xp_delta) THEN
            RAISE EXCEPTION 'dailyXp must reflect awarded XP gains' USING ERRCODE = '42501';
          END IF;
        ELSE
          -- Calendar reset rollover: bound gain by actual elapsed days since previous cloud save.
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

      -- Validate streak progression: at most +1 per new calendar active date; bestStreak cannot exceed valid peak.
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

      -- Prevent inflating new/modified history entries beyond DAILY_XP_CAP (preserves untouched legacy entries).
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

  -- Enforce server-derived canonical level in state JSONB.
  NEW.state := jsonb_set(NEW.state, '{level}', to_jsonb(public.stryven_level_from_xp(v_new_xp)), true);
  NEW.state := jsonb_set(NEW.state, '{bestStreak}', to_jsonb(v_new_best_streak), true);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_user_state_progression ON public.user_state;
CREATE TRIGGER trg_enforce_user_state_progression
  BEFORE INSERT OR UPDATE ON public.user_state
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_user_state_progression();

REVOKE ALL ON FUNCTION public.enforce_user_state_progression() FROM PUBLIC, anon, authenticated;


ALTER TABLE public.user_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_state FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_state FROM authenticated;
GRANT SELECT ON TABLE public.user_state TO authenticated;
DROP POLICY IF EXISTS insert_own_state ON public.user_state;
DROP POLICY IF EXISTS update_own_state ON public.user_state;
DROP POLICY IF EXISTS delete_own_state ON public.user_state;
DROP POLICY IF EXISTS select_own_state ON public.user_state;
CREATE POLICY select_own_state ON public.user_state
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workout_sessions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.workout_sessions FROM authenticated;
GRANT SELECT ON TABLE public.workout_sessions TO authenticated;
DROP POLICY IF EXISTS insert_own_workouts ON public.workout_sessions;
DROP POLICY IF EXISTS update_own_workouts ON public.workout_sessions;
DROP POLICY IF EXISTS delete_own_workouts ON public.workout_sessions;
DROP POLICY IF EXISTS select_own_workouts ON public.workout_sessions;
CREATE POLICY select_own_workouts ON public.workout_sessions
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.leaderboard FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.syrox_user_exercises FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.workout_plans FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.leaderboard TO authenticated;
