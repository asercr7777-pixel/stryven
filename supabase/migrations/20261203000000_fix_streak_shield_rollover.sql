-- ============================================================================
-- Migration: Fix Streak Shield Daily Rollover Continuity
-- Compatibility:
--   * Idempotent additive function replacement matching
--     20261119010000_security_blocker_remediation.sql.
--   * Must be applied AFTER 20261119010000_security_blocker_remediation.sql.
--   * Preserves all user_state rows and existing SECURITY DEFINER / search_path
--     guarantees; only updates stryven_perform_daily_rollover so consuming a
--     Streak Shield on a 1-day gap (v_diff = 2) advances lastActiveDate to
--     (p_today - 1), preventing same-day activity resets or double consumption.
-- ============================================================================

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
  v_last_active_str text;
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
    v_last_active_str := NULLIF(BTRIM(p_state->>'lastActiveDate'), '');
    v_last_active := public.stryven_try_parse_date(v_last_active_str);
    IF v_last_active IS NOT NULL AND v_streak > 0 THEN
      v_diff := (p_today - v_last_active);
      IF v_diff = 2 AND v_shield > 0 THEN
        v_shield := v_shield - 1;
        v_last_active_str := to_char(p_today - 1, 'YYYY-MM-DD');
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
    IF v_last_active_str IS NOT NULL THEN
      p_state := jsonb_set(p_state, '{lastActiveDate}', to_jsonb(v_last_active_str), true);
    END IF;
  END IF;

  RETURN p_state;
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_perform_daily_rollover(jsonb, date) FROM PUBLIC, anon, authenticated;
