-- ==============================================================================
-- STRYVEN Additive Forward Migration: Study Daily XP Convergence,
-- Updated-At Triggers, Default Study Fields & Realtime Schema Reload
-- Safe additive migration (review manually before applying to production DB).
-- ==============================================================================

-- 1. Update default state factory to include all Study progression & daily cap fields
CREATE OR REPLACE FUNCTION public.stryven_build_default_state(
  p_today date DEFAULT CURRENT_DATE,
  p_username text DEFAULT 'Hunter'
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_today_str text := to_char(COALESCE(p_today, CURRENT_DATE), 'YYYY-MM-DD');
  v_name text := COALESCE(NULLIF(LEFT(BTRIM(p_username), 20), ''), 'Hunter');
  v_main_tasks jsonb := jsonb_build_array(
    jsonb_build_object('id','sleep','label','Sleep 8 hours','emoji','😴','points',60,'description','','category','body','enabled',true,'order',0),
    jsonb_build_object('id','train','label','Train for 1 hour','emoji','💪','points',100,'description','','category','body','enabled',true,'order',1),
    jsonb_build_object('id','pray','label','Pray','emoji','🕌','points',50,'description','','category','spirit','enabled',true,'order',2),
    jsonb_build_object('id','work','label','Work','emoji','💼','points',90,'description','','category','work','enabled',true,'order',3),
    jsonb_build_object('id','eat_healthy','label','Eat healthy','emoji','🥗','points',50,'description','','category','body','enabled',true,'order',4),
    jsonb_build_object('id','read_quran','label','Read 10 pages in Quran','emoji','📖','points',50,'description','','category','spirit','enabled',true,'order',5),
    jsonb_build_object('id','water','label','Drink 8 glasses of water','emoji','💧','points',40,'description','','category','body','enabled',true,'order',6)
  );
  v_core_completed jsonb := jsonb_build_object(
    'sleep', false, 'train', false, 'pray', false, 'work', false,
    'eat_healthy', false, 'read_quran', false, 'water', false
  );
BEGIN
  RETURN jsonb_build_object(
    'username', v_name,
    'avatar', '🐺',
    'avatarColor', '#7c3aed',
    'bannerColor', '#1e1b4b',
    'nameColor', '#fbbf24',
    'theme', 'void',
    'xp', 0,
    'level', 1,
    'coins', 0,
    'totalPoints', 0,
    'streak', 0,
    'bestStreak', 0,
    'lastActiveDate', NULL,
    'streakShield', 0,
    'coreCompleted', v_core_completed,
    'customCompleted', '{}'::jsonb,
    'dailyXp', 0,
    'dailyPoints', 0,
    'dailyCap', 10000,
    'lastDailyResetDate', v_today_str,
    'customTasks', '[]'::jsonb,
    'mainTasks', v_main_tasks,
    'workouts', jsonb_build_object('push','[]'::jsonb,'pull','[]'::jsonb,'leg','[]'::jsonb),
    'workoutsCompletedToday', 0,
    'workoutRewardsClaimedToday', jsonb_build_object('push',false,'pull',false,'leg',false),
    'lastWorkoutDate', NULL,
    'workoutSessions', '[]'::jsonb,
    'totalWorkoutSeconds', 0,
    'studyGoals', jsonb_build_object('dailyTargetMinutes',60,'weeklyTargetMinutes',300),
    'studySessions', '[]'::jsonb,
    'totalStudySeconds', 0,
    'studyDailyXpDate', v_today_str,
    'dailyStudyXp', 0,
    'schedule', '[]'::jsonb,
    'dungeonClearedToday', false,
    'lastDungeonDate', NULL,
    'dungeonsCleared', 0,
    'secretDungeonAvailable', false,
    'secretDungeonId', NULL,
    'secretDungeonExpiresAt', NULL,
    'lastLoginClaimDate', NULL,
    'loginStreak', 0,
    'lastSpinDate', NULL,
    'lastSpinRewardId', NULL,
    'dailyChallengeIds', jsonb_build_array('all_main','workout_done','three_quests'),
    'dailyChallengeCompleted', '{}'::jsonb,
    'dailyChallengeDate', v_today_str,
    'weeklyMissionIds', jsonb_build_array('weekly_training_3','weekly_missions_20','weekly_clear_3','weekly_streak_5','weekly_xp_1500'),
    'weeklyMissionCompleted', '{}'::jsonb,
    'weeklyMissionWeek', public.stryven_iso_week_key(COALESCE(p_today, CURRENT_DATE)),
    'inventory', jsonb_build_array(jsonb_build_object('id','ember','type','aura','obtainedAt',0,'favorite',false)),
    'equipped', jsonb_build_object('aura','ember','weapon',NULL,'title',NULL,'shield',NULL,'frame',NULL,'background',NULL),
    'backgroundType', 'default',
    'customBackground', NULL,
    'backgroundVideo', NULL,
    'backgroundBlur', 0,
    'backgroundDarken', 40,
    'backgroundBrightness', 100,
    'selectedBackgroundId', NULL,
    'achievements', '[]'::jsonb,
    'history', '[]'::jsonb,
    'notes', '{}'::jsonb,
    'chat', '[]'::jsonb,
    'friends', '[]'::jsonb,
    'soundEnabled', true,
    'notifications', jsonb_build_object('workout',true,'water',true,'sleep',true,'reading',true,'prayer',true,'tasks',true),
    'accessibility', jsonb_build_object('reducedMotion',false,'highContrast',false,'compactDensity',false),
    'privacy', jsonb_build_object('showOnLeaderboard',true),
    'seasonXp', 0,
    'seasonId', 'season-1',
    'doubleXpUntil', NULL,
    'easterEggsFound', '[]'::jsonb,
    'storyChapter', 0,
    'storyMission', 0,
    'storyChoices', '{}'::jsonb,
    'storyCompletedMissions', '{}'::jsonb,
    'storyBossDefeated', '{}'::jsonb,
    'shadowExtractedBossIds', '[]'::jsonb,
    'storyNpcReputation', '{}'::jsonb,
    'storyLoreUnlocked', '[]'::jsonb,
    'storyAchievements', '[]'::jsonb,
    'activeBossId', NULL,
    'bossHpRemaining', '{}'::jsonb,
    'bossDefeated', '{}'::jsonb,
    'chestInventory', jsonb_build_object('common_chest',1),
    'petId', NULL,
    'petLevel', 1,
    'petXp', 0,
    'battlePassTier', 1,
    'battlePassXp', 0,
    'battlePassPremium', false,
    'battlePassClaimedFree', '[]'::jsonb,
    'battlePassClaimedPremium', '[]'::jsonb,
    'lastFortuneDate', NULL,
    'lastFortuneLuck', 3,
    'lastFortuneQuote', '',
    'milestoneClaimed', '[]'::jsonb,
    'prestigeLevel', 0,
    'prestigeMultiplier', 1,
    'dailyShopSeed', NULL,
    'dailyShopDate', NULL,
    'secretShopAvailable', false,
    'secretShopExpiresAt', NULL,
    'searchHistory', '[]'::jsonb,
    'rankRewardsClaimed', '[]'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_build_default_state(date, text) FROM PUBLIC, anon, authenticated;

-- 2. Update daily rollover to reset dailyStudyXp & studyDailyXpDate while preserving shielded 1-day continuity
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
    p_state := jsonb_set(p_state, '{studyDailyXpDate}', to_jsonb(v_today_text), true);
    p_state := jsonb_set(p_state, '{dailyStudyXp}', '0'::jsonb, true);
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

-- 3. Update dispatch_stryven_action so complete_study_session & reset_my_progression keep studyDailyXpDate/dailyStudyXp synced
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

  -- Study variables
  v_study_subject_id_raw text;
  v_study_subject_id uuid := NULL;
  v_study_subject_title text;
  v_study_subject_color text;
  v_study_notes text;
  v_study_idem_key text;
  v_study_last_at timestamptz;
  v_study_24h_count int;
  v_study_24h_seconds bigint;
  v_study_today_xp bigint;
  v_study_xp_raw bigint;
  v_study_xp bigint;
  v_study_budget_left bigint;
  v_study_sessions_arr jsonb;
  v_study_total_secs bigint;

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

  ELSIF p_action = 'complete_study_session' THEN
    IF NOT (p_payload ? 'durationSeconds') THEN
      RAISE EXCEPTION 'durationSeconds required' USING ERRCODE = '22023';
    END IF;
    v_duration := public.stryven_try_parse_int(p_payload->>'durationSeconds', -1);
    IF v_duration < 1 OR v_duration > 28800 THEN
      RAISE EXCEPTION 'Study durationSeconds must be between 1 and 28800' USING ERRCODE = '22023';
    END IF;

    v_local_id := NULLIF(LEFT(BTRIM(COALESCE(p_payload->>'localId', '')), 80), '');
    IF v_local_id IS NULL THEN
      v_local_id := gen_random_uuid()::text;
    END IF;

    v_study_idem_key := v_ep_prefix || 'study:' || v_local_id;
    IF EXISTS (
      SELECT 1 FROM public.progression_events
      WHERE user_id = v_uid AND action_type = 'study_session_log' AND idempotency_key = v_study_idem_key
    ) OR EXISTS (
      SELECT 1 FROM public.study_sessions
      WHERE user_id = v_uid AND local_id = v_local_id
    ) THEN
      RETURN v_state;
    END IF;

    v_study_subject_id_raw := NULLIF(BTRIM(COALESCE(p_payload->>'subjectId', '')), '');
    v_study_subject_id := NULL;
    v_study_subject_title := LEFT(COALESCE(NULLIF(BTRIM(p_payload->>'subjectTitle'), ''), 'Unassigned Focus'), 60);
    v_study_subject_color := CASE
      WHEN COALESCE(p_payload->>'subjectColor', '') ~ '^#[0-9A-Fa-f]{6}$' THEN (p_payload->>'subjectColor')
      ELSE '#38bdf8'
    END;

    IF v_study_subject_id_raw IS NOT NULL AND v_study_subject_id_raw ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      SELECT id, title, color
        INTO v_study_subject_id, v_study_subject_title, v_study_subject_color
      FROM public.study_subjects
      WHERE id = v_study_subject_id_raw::uuid AND user_id = v_uid
      LIMIT 1;
    END IF;

    v_study_notes := LEFT(COALESCE(p_payload->>'notes', ''), 500);

    SELECT
      MAX(created_at),
      count(*)::int,
      COALESCE(SUM(duration_seconds), 0)::bigint
    INTO v_study_last_at, v_study_24h_count, v_study_24h_seconds
    FROM public.study_sessions
    WHERE user_id = v_uid
      AND ended_at >= (now() - interval '24 hours');

    SELECT COALESCE(SUM(xp_awarded), 0)::bigint
      INTO v_study_today_xp
    FROM public.study_sessions
    WHERE user_id = v_uid
      AND date_key = v_today_text;

    IF v_study_24h_count >= 12 THEN
      RAISE EXCEPTION 'Daily study session limit reached (12/day)' USING ERRCODE = '42501';
    END IF;
    IF (v_study_24h_seconds + v_duration) > 36000 THEN
      RAISE EXCEPTION 'Daily logged study duration limit exceeded (10h/day)' USING ERRCODE = '42501';
    END IF;

    IF v_study_last_at IS NOT NULL THEN
      IF extract(epoch FROM (now() - v_study_last_at)) < GREATEST(5, CASE WHEN v_duration >= 300 THEN (v_duration - 10) ELSE 5 END) THEN
        RAISE EXCEPTION 'Study session duration exceeds elapsed time since previous session' USING ERRCODE = '42501';
      END IF;
    ELSE
      SELECT u.created_at INTO v_account_created_at FROM auth.users AS u WHERE u.id = v_uid;
      IF v_duration >= 300 AND extract(epoch FROM (now() - COALESCE(v_account_created_at, now()))) < (v_duration - 10) THEN
        RAISE EXCEPTION 'First study session duration exceeds elapsed account age' USING ERRCODE = '42501';
      END IF;
    END IF;

    v_study_xp := 0;
    IF v_duration >= 300 THEN
      v_study_xp_raw := LEAST(180::bigint, floor(v_duration / 60)::bigint * 3);
      v_study_budget_left := GREATEST(0::bigint, 600::bigint - COALESCE(v_study_today_xp, 0));
      v_study_xp := LEAST(v_study_xp_raw, v_study_budget_left);
    END IF;

    v_ended_at := now();
    v_started_at := v_ended_at - make_interval(secs => v_duration);

    INSERT INTO public.progression_events (user_id, action_type, idempotency_key, xp_awarded, points_awarded, coins_delta, metadata)
    VALUES (
      v_uid,
      'study_session_log',
      v_study_idem_key,
      v_study_xp,
      v_study_xp,
      0,
      jsonb_build_object('localId', v_local_id, 'duration_seconds', v_duration, 'day', v_today_text, 'epoch', v_epoch)
    )
    ON CONFLICT (user_id, action_type, idempotency_key) DO NOTHING;
    IF NOT FOUND THEN
      RETURN v_state;
    END IF;

    INSERT INTO public.study_sessions (
      user_id, subject_id, local_id, subject_title, subject_color,
      duration_seconds, started_at, ended_at, date_key, xp_awarded, notes
    )
    VALUES (
      v_uid, v_study_subject_id, v_local_id, v_study_subject_title, v_study_subject_color,
      v_duration, v_started_at, v_ended_at, v_today_text, v_study_xp::int, v_study_notes
    )
    ON CONFLICT (user_id, local_id) DO NOTHING;

    SELECT
      COALESCE(jsonb_agg(jsonb_build_object(
        'id', ss.id::text,
        'localId', ss.local_id,
        'subjectId', ss.subject_id,
        'subjectTitle', ss.subject_title,
        'subjectColor', ss.subject_color,
        'durationSeconds', ss.duration_seconds,
        'startedAt', floor(extract(epoch FROM ss.started_at) * 1000)::bigint,
        'endedAt', floor(extract(epoch FROM ss.ended_at) * 1000)::bigint,
        'dateKey', ss.date_key,
        'xpAwarded', ss.xp_awarded,
        'notes', ss.notes
      ) ORDER BY ss.ended_at DESC), '[]'::jsonb),
      COALESCE(SUM(ss.duration_seconds), 0)::bigint
    INTO v_study_sessions_arr, v_study_total_secs
    FROM (SELECT * FROM public.study_sessions WHERE user_id = v_uid ORDER BY ended_at DESC LIMIT 500) AS ss;

    SELECT COALESCE(SUM(xp_awarded), 0)::bigint
      INTO v_study_today_xp
    FROM public.study_sessions
    WHERE user_id = v_uid
      AND date_key = v_today_text;

    v_state := jsonb_set(v_state, '{studySessions}', v_study_sessions_arr, true);
    v_state := jsonb_set(v_state, '{totalStudySeconds}', to_jsonb(v_study_total_secs), true);
    v_state := jsonb_set(v_state, '{studyDailyXpDate}', to_jsonb(v_today_text), true);
    v_state := jsonb_set(v_state, '{dailyStudyXp}', to_jsonb(v_study_today_xp), true);

    IF v_study_xp > 0 OR v_duration >= 300 THEN
      v_state := public.stryven_apply_reward_and_streak(v_state, v_today, v_study_xp, v_study_xp, 0, false, (v_duration >= 300));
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
      WHEN 'SS_SHADOW_DARK' THEN v_rank_req := 19000; v_rank_items := '[{"type":"aura","id":"abyss"},{"type":"weapon","id":"abyss_greatsword"}]'::jsonb;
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
        'privacy', COALESCE(v_state->'privacy', '{"showOnLeaderboard":true}'::jsonb),
        'studyGoals', COALESCE(v_state->'studyGoals', '{"dailyTargetMinutes":60,"weeklyTargetMinutes":300}'::jsonb),
        'studySessions', '[]'::jsonb,
        'totalStudySeconds', 0,
        'studyDailyXpDate', v_today_text,
        'dailyStudyXp', 0
      );
    DELETE FROM public.workout_sessions WHERE user_id = v_uid;
    DELETE FROM public.study_sessions WHERE user_id = v_uid;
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

REVOKE ALL ON FUNCTION public.dispatch_stryven_action(text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_stryven_action(text, jsonb, text) TO authenticated;

-- 4. Server-authoritative BEFORE UPDATE updated_at trigger for Last-Write-Wins cross-device sync
CREATE OR REPLACE FUNCTION public.stryven_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_touch_updated_at() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_tbl text;
  v_trg text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'workout_plans',
    'study_subjects',
    'study_tasks',
    'study_revisions',
    'study_goals'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'updated_at'
    ) THEN
      v_trg := 'trg_' || v_tbl || '_touch_updated_at';
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', v_trg, v_tbl);
      EXECUTE format(
        'CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.stryven_touch_updated_at()',
        v_trg,
        v_tbl
      );
    END IF;
  END LOOP;
END
$$;

-- 5. Re-assert Realtime publication coverage across synced tables
DO $$
DECLARE
  v_table text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY ARRAY[
      'user_state',
      'profiles',
      'workout_plans',
      'workout_sessions',
      'study_subjects',
      'study_tasks',
      'study_revisions',
      'study_goals',
      'study_sessions'
    ] LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = v_table
      ) THEN
        BEGIN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
        EXCEPTION
          WHEN duplicate_object THEN NULL;
          WHEN undefined_object THEN NULL;
        END;
      END IF;
    END LOOP;
  END IF;
END
$$;

-- 6. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
