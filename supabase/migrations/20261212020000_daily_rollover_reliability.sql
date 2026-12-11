-- Complete daily rollover: persist the previous day and reset all daily-only flags.
CREATE OR REPLACE FUNCTION public.stryven_perform_daily_rollover(p_state jsonb, p_today date)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_state jsonb := coalesce(p_state,'{}'::jsonb);
  v_prev date := public.stryven_try_parse_date(p_state->>'lastDailyResetDate');
  v_today_text text := to_char(p_today,'YYYY-MM-DD');
  v_week text := public.stryven_iso_week_key(p_today);
  v_history jsonb := coalesce(p_state->'history','[]'::jsonb);
  v_core jsonb := coalesce(p_state->'coreCompleted','{}'::jsonb);
  v_custom jsonb := coalesce(p_state->'customCompleted','{}'::jsonb);
  v_enabled integer;
  v_done integer;
  v_custom_done integer;
  v_score integer;
  v_all_done boolean;
  v_record jsonb;
  v_workouts jsonb := coalesce(p_state->'workouts','{}'::jsonb);
  v_day record;
  v_day_array jsonb;
  v_challenges jsonb;
  v_last_active date := public.stryven_try_parse_date(p_state->>'lastActiveDate');
  v_streak integer := public.stryven_try_parse_int(p_state->>'streak',0);
  v_best integer := public.stryven_try_parse_int(p_state->>'bestStreak',0);
  v_shield integer := public.stryven_try_parse_int(p_state->>'streakShield',0);
BEGIN
  IF v_prev IS NOT NULL AND v_prev >= p_today THEN
    RETURN jsonb_set(v_state,'{lastDailyResetDate}',to_jsonb(v_today_text),true);
  END IF;
  IF v_prev IS NOT NULL THEN
    SELECT count(*) FILTER (WHERE coalesce((t->>'enabled'),'true') <> 'false'),
           count(*) FILTER (WHERE coalesce((t->>'enabled'),'true') <> 'false' AND coalesce((v_core->>(t->>'id')),'false')='true')
      INTO v_enabled,v_done
    FROM jsonb_array_elements(coalesce(v_state->'mainTasks','[]'::jsonb)) t;
    SELECT count(*) FILTER (WHERE coalesce((v_custom->>(t->>'id')),'false')='true')
      INTO v_custom_done
    FROM jsonb_array_elements(coalesce(v_state->'customTasks','[]'::jsonb)) t;
    v_all_done := (v_enabled > 0 AND v_done = v_enabled);
    v_score := CASE WHEN (v_enabled + coalesce(jsonb_array_length(v_state->'customTasks'),0))=0 THEN 0
      ELSE round(100.0*(v_done+v_custom_done)/(v_enabled+coalesce(jsonb_array_length(v_state->'customTasks'),0)))::int END;
    v_record := jsonb_build_object(
      'date',to_char(v_prev,'YYYY-MM-DD'),'coreCompleted',v_core,'customCompleted',v_custom,
      'xpGained',greatest(0,public.stryven_try_parse_int(v_state->>'dailyXp',0)),
      'pointsGained',greatest(0,public.stryven_try_parse_int(v_state->>'dailyPoints',0)),
      'workoutCompleted',public.stryven_try_parse_int(v_state->>'workoutsCompletedToday',0)>0,
      'dungeonCleared',coalesce((v_state->>'dungeonClearedToday')::boolean,false),
      'allMainDone',v_all_done,'disciplineScore',v_score
    );
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_history) h WHERE h->>'date'=v_prev::text) THEN
      v_history := v_history || jsonb_build_array(v_record);
    END IF;
    IF v_last_active IS NOT NULL AND p_today-v_last_active > 1 AND v_streak > 0 THEN
      IF p_today-v_last_active = 2 AND v_shield > 0 THEN
        v_shield := v_shield-1;
      ELSE
        v_streak := 0;
      END IF;
    END IF;
  END IF;
  v_state := jsonb_set(v_state,'{history}',v_history,true);
  v_state := jsonb_set(v_state,'{coreCompleted}','{}'::jsonb,true);
  v_state := jsonb_set(v_state,'{customCompleted}','{}'::jsonb,true);
  v_state := jsonb_set(v_state,'{dailyXp}',to_jsonb(0),true);
  v_state := jsonb_set(v_state,'{dailyPoints}',to_jsonb(0),true);
  v_state := jsonb_set(v_state,'{lastDailyResetDate}',to_jsonb(v_today_text),true);
  v_state := jsonb_set(v_state,'{workoutsCompletedToday}',to_jsonb(0),true);
  v_state := jsonb_set(v_state,'{workoutRewardsClaimedToday}',jsonb_build_object('push',false,'pull',false,'leg',false),true);
  v_state := jsonb_set(v_state,'{dungeonClearedToday}','false'::jsonb,true);
  v_state := jsonb_set(v_state,'{streak}',to_jsonb(v_streak),true);
  v_state := jsonb_set(v_state,'{bestStreak}',to_jsonb(greatest(v_best,v_streak)),true);
  v_state := jsonb_set(v_state,'{streakShield}',to_jsonb(v_shield),true);
  v_state := jsonb_set(v_state,'{studyDailyXpDate}',to_jsonb(v_today_text),true);
  v_state := jsonb_set(v_state,'{dailyStudyXp}',to_jsonb(0),true);
  IF (v_state->>'weeklyMissionWeek') IS DISTINCT FROM v_week THEN
    v_state := jsonb_set(v_state,'{weeklyMissionWeek}',to_jsonb(v_week),true);
    v_state := jsonb_set(v_state,'{weeklyMissionIds}',jsonb_build_array('weekly_training_3','weekly_missions_20','weekly_clear_3','weekly_streak_5','weekly_xp_1500'),true);
    v_state := jsonb_set(v_state,'{weeklyMissionCompleted}','{}'::jsonb,true);
  END IF;

  -- Daily objectives are deterministic for the date, so every device receives
  -- the same three objectives and refresh cannot reroll them.
  SELECT jsonb_agg(to_jsonb(challenge_id) ORDER BY md5(v_today_text || ':' || challenge_id))
    INTO v_challenges
  FROM (
    SELECT challenge_id
    FROM unnest(ARRAY['all_main','workout_done','drink_water','read_20','three_quests']::text[]) AS candidates(challenge_id)
    ORDER BY md5(v_today_text || ':' || challenge_id)
    LIMIT 3
  ) selected;
  v_state := jsonb_set(v_state,'{dailyChallengeIds}',coalesce(v_challenges,'[]'::jsonb),true);
  v_state := jsonb_set(v_state,'{dailyChallengeCompleted}','{}'::jsonb,true);
  v_state := jsonb_set(v_state,'{dailyChallengeDate}',to_jsonb(v_today_text),true);

  -- Reset per-day completion flags without deleting the exercise/schedule definitions.
  FOR v_day IN SELECT key, value FROM jsonb_each(v_workouts) LOOP
    SELECT coalesce(jsonb_agg(jsonb_set(exercise,'{completed}','false'::jsonb,true)),'[]'::jsonb)
      INTO v_day_array
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_day.value)='array' THEN v_day.value ELSE '[]'::jsonb END) exercise;
    v_workouts := jsonb_set(v_workouts,ARRAY[v_day.key],v_day_array,true);
  END LOOP;
  v_state := jsonb_set(v_state,'{workouts}',v_workouts,true);
  SELECT coalesce(jsonb_agg(jsonb_set(slot,'{completed}','false'::jsonb,true)),'[]'::jsonb)
    INTO v_day_array
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_state->'schedule')='array' THEN v_state->'schedule' ELSE '[]'::jsonb END) slot;
  v_state := jsonb_set(v_state,'{schedule}',coalesce(v_day_array,'[]'::jsonb),true);
  v_state := jsonb_set(v_state,'{secretDungeonAvailable}','false'::jsonb,true);
  v_state := jsonb_set(v_state,'{secretDungeonId}','null'::jsonb,true);
  v_state := jsonb_set(v_state,'{secretDungeonExpiresAt}','null'::jsonb,true);
  RETURN v_state;
END; $$;
NOTIFY pgrst, 'reload schema';
