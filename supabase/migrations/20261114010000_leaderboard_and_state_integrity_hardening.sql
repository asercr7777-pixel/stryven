-- Server-authoritative progression & leaderboard synchronization hardening for STRYVEN.
-- Must be applied AFTER 20261114000000_leaderboard_weekly_and_streak_integrity.sql.
-- Security guarantees:
--   1. public.user_state writes are validated by enforce_user_state_progression() so clients
--      cannot inject arbitrary XP (> 10,000/day cap), backdate/future-date resets, desync
--      dailyXp from xp gains, inflate streaks (> +1 per active calendar day), or forge level.
--   2. public.leaderboard cannot be INSERTed/UPDATEd directly by clients (revoked in 20261114000000).
--   3. public.sync_my_leaderboard_entry(text) reads auth.uid()'s trusted user_state row,
--      recomputes XP, level, canonical rank, weekly XP, streak, discipline score, and quests
--      completed purely server-side, and upserts only auth.uid()'s row (or deletes on Hide Me).
--   4. Existing user rows & historical data are preserved untouched.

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

REVOKE ALL ON FUNCTION public.stryven_level_from_xp(bigint) FROM PUBLIC, anon, authenticated;

-- 2. ISO-8601 week key helper (matches src/lib/streak.ts getWeekKey: 'YYYY-Www').
CREATE OR REPLACE FUNCTION public.stryven_iso_week_key(p_date date)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT to_char(COALESCE(p_date, CURRENT_DATE), 'IYYY-"W"IW');
$$;

REVOKE ALL ON FUNCTION public.stryven_iso_week_key(date) FROM PUBLIC, anon, authenticated;

-- 3. Safe YYYY-MM-DD text parser returning NULL on malformed strings.
CREATE OR REPLACE FUNCTION public.stryven_try_parse_date(p_text text)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  IF p_text IS NULL OR p_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN NULL;
  END IF;
  RETURN to_date(p_text, 'YYYY-MM-DD');
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_try_parse_date(text) FROM PUBLIC, anon, authenticated;

-- 3b. Safe numeric JSONB text parsers so legacy decimals or malformed strings never trigger 22P02.
CREATE OR REPLACE FUNCTION public.stryven_try_parse_bigint(p_text text, p_default bigint DEFAULT 0)
RETURNS bigint
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_trimmed text;
BEGIN
  IF p_text IS NULL THEN
    RETURN p_default;
  END IF;
  v_trimmed := BTRIM(p_text);
  IF v_trimmed = '' OR v_trimmed !~ '^-?\d+(\.\d+)?$' THEN
    RETURN p_default;
  END IF;
  RETURN floor(v_trimmed::numeric)::bigint;
EXCEPTION WHEN others THEN
  RETURN p_default;
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_try_parse_bigint(text, bigint) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.stryven_try_parse_int(p_text text, p_default int DEFAULT 0)
RETURNS int
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_val bigint;
BEGIN
  v_val := public.stryven_try_parse_bigint(p_text, p_default::bigint);
  IF v_val > 2147483647 THEN RETURN 2147483647; END IF;
  IF v_val < -2147483648 THEN RETURN -2147483648; END IF;
  RETURN v_val::int;
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_try_parse_int(text, int) FROM PUBLIC, anon, authenticated;

-- 4. Authoritative user_state write guard: blocks forged XP, weekly history inflation, and streak jumps.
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

-- 5. Defense-in-depth leaderboard write integrity trigger (runs even on internal RPC upserts).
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

  -- Sanitize avatar URL values (preserve emoji emblems; strip unsafe schemes and private bucket signed URLs)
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

  -- Never allow private/uploaded URLs or non-preset strings inside public leaderboard background_value
  IF NEW.background_type = 'animated' AND NEW.background_value ~ '^[A-Za-z0-9_-]{1,64}$' THEN
    NEW.background_value := BTRIM(NEW.background_value);
  ELSE
    NEW.background_type := 'default';
    NEW.background_value := NULL;
  END IF;

  -- Derive canonical rank tier server-side from xp (matches src/data/ranks.ts)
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

DROP TRIGGER IF EXISTS trg_enforce_leaderboard_integrity ON public.leaderboard;
CREATE TRIGGER trg_enforce_leaderboard_integrity
  BEFORE INSERT OR UPDATE ON public.leaderboard
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_leaderboard_integrity();

REVOKE ALL ON FUNCTION public.enforce_leaderboard_integrity() FROM PUBLIC, anon, authenticated;

-- 6. Server-authoritative leaderboard sync RPC.
-- Takes NO progression arguments from client; derives every metric strictly from user_state & profiles.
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

  v_rec jsonb;
  v_rec_date date;
  v_rec_date_key text;
  v_rec_xp bigint;
  v_rec_quests int;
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

  -- Aggregate weekly XP & prior quest completions deduplicated by calendar date so duplicate day rows cannot inflate scores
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

  -- Compute today's discipline score (matches calculateDisciplineScoreFromTasks)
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

REVOKE ALL ON FUNCTION public.sync_my_leaderboard_entry(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_my_leaderboard_entry(text) TO authenticated;

-- 7. Owner-only Hide Me RPC (removes caller's own leaderboard row cleanly).
CREATE OR REPLACE FUNCTION public.hide_my_leaderboard_entry()
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.leaderboard WHERE user_id = v_uid;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.hide_my_leaderboard_entry() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_my_leaderboard_entry() TO authenticated;

-- 8. Clamp workout_sessions duration_seconds to reasonable bounds (0..86400) on writes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'workout_sessions_duration_bounds'
      AND conrelid = 'public.workout_sessions'::regclass
  ) THEN
    ALTER TABLE public.workout_sessions
      ADD CONSTRAINT workout_sessions_duration_bounds
      CHECK (duration_seconds >= 0 AND duration_seconds <= 86400) NOT VALID;
  END IF;
END $$;

-- 9. Ensure user_state.state is always a JSON object.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_state_is_json_object'
      AND conrelid = 'public.user_state'::regclass
  ) THEN
    ALTER TABLE public.user_state
      ADD CONSTRAINT user_state_is_json_object
      CHECK (jsonb_typeof(state) = 'object') NOT VALID;
  END IF;
END $$;
