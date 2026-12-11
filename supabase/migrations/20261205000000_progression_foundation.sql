-- STRYVEN progression foundation required by 2026-12-06 convergence migration.
-- Additive only: creates missing event ledger/epoch and deterministic helpers.
-- Existing user_state/profile/leaderboard/workout rows are not deleted or rewritten.
ALTER TABLE public.user_state
  ADD COLUMN IF NOT EXISTS progression_epoch integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.progression_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  idempotency_key text NOT NULL,
  xp_awarded bigint NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  points_awarded bigint NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  coins_delta bigint NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT progression_events_idempotency UNIQUE (user_id, action_type, idempotency_key)
);
CREATE INDEX IF NOT EXISTS progression_events_user_created_idx
  ON public.progression_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS progression_events_user_action_idx
  ON public.progression_events(user_id, action_type, created_at DESC);
ALTER TABLE public.progression_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS progression_events_select_own ON public.progression_events;
CREATE POLICY progression_events_select_own ON public.progression_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON public.progression_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.progression_events TO authenticated;

CREATE OR REPLACE FUNCTION public.stryven_try_parse_int(p_value text, p_fallback integer DEFAULT 0)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) !~ '^-?\\d+$' THEN RETURN p_fallback; END IF;
  RETURN p_value::integer;
EXCEPTION WHEN OTHERS THEN RETURN p_fallback;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_try_parse_bigint(p_value text, p_fallback bigint DEFAULT 0)
RETURNS bigint LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) !~ '^-?\\d+$' THEN RETURN p_fallback; END IF;
  RETURN p_value::bigint;
EXCEPTION WHEN OTHERS THEN RETURN p_fallback;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_try_parse_date(p_value text)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) !~ '^\\d{4}-\\d{2}-\\d{2}$' THEN RETURN NULL; END IF;
  RETURN p_value::date;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_resolve_today(p_today_key text DEFAULT NULL)
RETURNS date LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_date date;
BEGIN
  v_date := public.stryven_try_parse_date(p_today_key);
  IF v_date IS NOT NULL AND v_date BETWEEN (CURRENT_DATE - 1) AND (CURRENT_DATE + 1) THEN RETURN v_date; END IF;
  RETURN (now() AT TIME ZONE 'Africa/Cairo')::date;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_iso_week_key(p_date date)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT to_char(p_date, 'IYYY-"W"IW');
$$;

CREATE OR REPLACE FUNCTION public.stryven_canonical_core_task_points(p_task_id text)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_task_id
    WHEN 'sleep' THEN 60 WHEN 'train' THEN 100 WHEN 'pray' THEN 50
    WHEN 'work' THEN 90 WHEN 'eat_healthy' THEN 50 WHEN 'read_quran' THEN 50
    WHEN 'water' THEN 40 ELSE NULL END;
$$;

CREATE OR REPLACE FUNCTION public.stryven_build_default_state(p_today date, p_username text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'username', left(coalesce(nullif(btrim(p_username), ''), 'Hunter'), 20),
    'avatar', '🐺', 'avatarColor', '#7c3aed', 'bannerColor', '#1e1b4b',
    'nameColor', '#fbbf24', 'theme', 'void',
    'xp', 0, 'level', 1, 'coins', 0, 'totalPoints', 0,
    'streak', 0, 'bestStreak', 0, 'lastActiveDate', NULL, 'streakShield', 0,
    'coreCompleted', '{}'::jsonb, 'customCompleted', '{}'::jsonb,
    'dailyXp', 0, 'dailyPoints', 0, 'dailyCap', 10000,
    'lastDailyResetDate', to_char(p_today, 'YYYY-MM-DD'),
    'mainTasks', jsonb_build_array(
      jsonb_build_object('id','sleep','label','Sleep','emoji','🌙','points',60,'enabled',true,'order',0),
      jsonb_build_object('id','train','label','Train','emoji','⚡','points',100,'enabled',true,'order',1),
      jsonb_build_object('id','pray','label','Pray','emoji','🕌','points',50,'enabled',true,'order',2),
      jsonb_build_object('id','work','label','Work','emoji','🎯','points',90,'enabled',true,'order',3),
      jsonb_build_object('id','eat_healthy','label','Eat Healthy','emoji','🥗','points',50,'enabled',true,'order',4),
      jsonb_build_object('id','read_quran','label','Read Quran','emoji','📖','points',50,'enabled',true,'order',5),
      jsonb_build_object('id','water','label','Drink Water','emoji','💧','points',40,'enabled',true,'order',6)
    ),
    'customTasks','[]'::jsonb, 'history','[]'::jsonb,
    'workoutSessions','[]'::jsonb, 'totalWorkoutSeconds',0,
    'studyGoals',jsonb_build_object('dailyTargetMinutes',60,'weeklyTargetMinutes',300),
    'studySessions','[]'::jsonb, 'totalStudySeconds',0,
    'studyDailyXpDate',to_char(p_today,'YYYY-MM-DD'),'dailyStudyXp',0,
    'dailyChallengeIds','[]'::jsonb,'dailyChallengeCompleted','{}'::jsonb,
    'dailyChallengeDate',to_char(p_today,'YYYY-MM-DD'),
    'weeklyMissionIds','[]'::jsonb,'weeklyMissionCompleted','{}'::jsonb,
    'weeklyMissionWeek',public.stryven_iso_week_key(p_today),
    'inventory',jsonb_build_array(jsonb_build_object('id','ember','type','aura','obtainedAt',floor(extract(epoch from now())*1000),'favorite',false)),
    'equipped',jsonb_build_object('aura','ember','weapon',NULL,'title',NULL,'shield',NULL,'frame',NULL,'background',NULL),
    'achievements','[]'::jsonb,'notes','{}'::jsonb,'soundEnabled',true,
    'notifications',jsonb_build_object('workout',true,'water',true,'sleep',true,'reading',true,'prayer',true,'tasks',true),
    'accessibility',jsonb_build_object('reducedMotion',false,'highContrast',false,'compactDensity',false),
    'privacy',jsonb_build_object('showOnLeaderboard',true),
    'rankRewardsClaimed','[]'::jsonb,'milestoneClaimed','[]'::jsonb
  );
$$;

CREATE OR REPLACE FUNCTION public.stryven_count_total_quests(p_state jsonb, p_today_key text)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT
    coalesce((SELECT sum(
      (SELECT count(*) FROM jsonb_each(coalesce(h->'coreCompleted','{}'::jsonb)) e WHERE e.value='true'::jsonb) +
      (SELECT count(*) FROM jsonb_each(coalesce(h->'customCompleted','{}'::jsonb)) e WHERE e.value='true'::jsonb)
    ) FROM jsonb_array_elements(coalesce(p_state->'history','[]'::jsonb)) h
      WHERE h->>'date' IS DISTINCT FROM p_today_key),0)
    + greatest(
      coalesce((SELECT
        (SELECT count(*) FROM jsonb_each(coalesce(h->'coreCompleted','{}'::jsonb)) e WHERE e.value='true'::jsonb) +
        (SELECT count(*) FROM jsonb_each(coalesce(h->'customCompleted','{}'::jsonb)) e WHERE e.value='true'::jsonb)
        FROM jsonb_array_elements(coalesce(p_state->'history','[]'::jsonb)) h WHERE h->>'date'=p_today_key LIMIT 1),0),
      (SELECT count(*) FROM jsonb_each(coalesce(p_state->'coreCompleted','{}'::jsonb)) e WHERE e.value='true'::jsonb) +
      (SELECT count(*) FROM jsonb_each(coalesce(p_state->'customCompleted','{}'::jsonb)) e WHERE e.value='true'::jsonb)
    );
$$;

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
    v_state := jsonb_set(v_state,'{weeklyMissionCompleted}','{}'::jsonb,true);
  END IF;
  RETURN v_state;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_apply_reward_and_streak(
  p_state jsonb, p_today date, p_xp bigint, p_points bigint, p_coins bigint,
  p_apply_multiplier boolean, p_mark_activity boolean
)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_state jsonb := p_state;
  v_requested bigint := greatest(0,coalesce(p_xp,0));
  v_current_daily bigint := greatest(0,public.stryven_try_parse_bigint(p_state->>'dailyXp',0));
  v_awarded bigint;
  v_points bigint := greatest(0,coalesce(p_points,0));
  v_total_xp bigint;
  v_level integer := 1;
  v_acc bigint := 0;
  v_need bigint;
  v_streak integer := public.stryven_try_parse_int(p_state->>'streak',0);
  v_best integer := public.stryven_try_parse_int(p_state->>'bestStreak',0);
  v_shield integer := public.stryven_try_parse_int(p_state->>'streakShield',0);
  v_last date := public.stryven_try_parse_date(p_state->>'lastActiveDate');
  v_diff integer;
  v_today_text text := to_char(p_today,'YYYY-MM-DD');
  v_history jsonb := coalesce(p_state->'history','[]'::jsonb);
  v_core jsonb := coalesce(p_state->'coreCompleted','{}'::jsonb);
  v_custom jsonb := coalesce(p_state->'customCompleted','{}'::jsonb);
  v_enabled integer;
  v_done integer;
  v_custom_done integer;
  v_score integer;
  v_record jsonb;
BEGIN
  IF p_apply_multiplier AND p_state->>'doubleXpUntil' IS NOT NULL
     AND public.stryven_try_parse_bigint(p_state->>'doubleXpUntil',0) > floor(extract(epoch from now())*1000)::bigint THEN
    v_requested := v_requested*2;
  END IF;
  v_awarded := least(v_requested,greatest(0,10000-v_current_daily));
  v_total_xp := greatest(0,public.stryven_try_parse_bigint(p_state->>'xp',0))+v_awarded;
  WHILE v_total_xp >= v_acc + floor(100*power(v_level::numeric,1.45))::bigint AND v_level < 500 LOOP
    v_acc := v_acc + floor(100*power(v_level::numeric,1.45))::bigint;
    v_level := v_level+1;
  END LOOP;
  v_state := jsonb_set(v_state,'{xp}',to_jsonb(v_total_xp),true);
  v_state := jsonb_set(v_state,'{level}',to_jsonb(v_level),true);
  v_state := jsonb_set(v_state,'{dailyXp}',to_jsonb(v_current_daily+v_awarded),true);
  v_state := jsonb_set(v_state,'{totalPoints}',to_jsonb(greatest(0,public.stryven_try_parse_bigint(p_state->>'totalPoints',0))+v_points),true);
  v_state := jsonb_set(v_state,'{dailyPoints}',to_jsonb(greatest(0,public.stryven_try_parse_bigint(p_state->>'dailyPoints',0))+v_points),true);
  v_state := jsonb_set(v_state,'{coins}',to_jsonb(greatest(0,public.stryven_try_parse_bigint(p_state->>'coins',0))+greatest(0,coalesce(p_coins,0))),true);
  IF p_mark_activity THEN
    IF v_last IS NULL THEN
      v_streak := greatest(1,v_streak+1);
    ELSE
      v_diff := p_today-v_last;
      IF v_diff > 0 THEN
        IF v_diff=1 OR v_streak=0 THEN v_streak := v_streak+1;
        ELSIF v_diff=2 AND v_shield>0 THEN v_streak:=v_streak+1; v_shield:=v_shield-1;
        ELSE v_streak:=1;
        END IF;
      END IF;
    END IF;
    v_best := greatest(v_best,v_streak);
    v_state := jsonb_set(v_state,'{streak}',to_jsonb(v_streak),true);
    v_state := jsonb_set(v_state,'{bestStreak}',to_jsonb(v_best),true);
    v_state := jsonb_set(v_state,'{lastActiveDate}',to_jsonb(v_today_text),true);
    v_state := jsonb_set(v_state,'{streakShield}',to_jsonb(v_shield),true);
  END IF;
  SELECT count(*) FILTER (WHERE coalesce(t->>'enabled','true')<>'false'),
         count(*) FILTER (WHERE coalesce(t->>'enabled','true')<>'false' AND coalesce(v_core->>(t->>'id'),'false')='true')
    INTO v_enabled,v_done FROM jsonb_array_elements(coalesce(v_state->'mainTasks','[]'::jsonb)) t;
  SELECT count(*) FILTER (WHERE coalesce(v_custom->>(t->>'id'),'false')='true')
    INTO v_custom_done FROM jsonb_array_elements(coalesce(v_state->'customTasks','[]'::jsonb)) t;
  v_score := CASE WHEN v_enabled+coalesce(jsonb_array_length(v_state->'customTasks'),0)=0 THEN 0
    ELSE round(100.0*(v_done+v_custom_done)/(v_enabled+coalesce(jsonb_array_length(v_state->'customTasks'),0)))::int END;
  v_record := jsonb_build_object('date',v_today_text,'coreCompleted',v_core,'customCompleted',v_custom,
    'xpGained',v_current_daily+v_awarded,'pointsGained',greatest(0,public.stryven_try_parse_bigint(p_state->>'dailyPoints',0))+v_points,
    'workoutCompleted',public.stryven_try_parse_int(v_state->>'workoutsCompletedToday',0)>0,
    'dungeonCleared',coalesce((v_state->>'dungeonClearedToday')::boolean,false),
    'allMainDone',(v_enabled>0 AND v_done=v_enabled),'disciplineScore',v_score);
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_history) h WHERE h->>'date'=v_today_text) THEN
    SELECT coalesce(jsonb_agg(CASE WHEN h->>'date'=v_today_text THEN v_record ELSE h END ORDER BY ord),'[]'::jsonb)
      INTO v_history FROM jsonb_array_elements(v_history) WITH ORDINALITY a(h,ord);
  ELSE
    v_history := v_history || jsonb_build_array(v_record);
  END IF;
  v_state := jsonb_set(v_state,'{history}',v_history,true);
  RETURN v_state;
END; $$;

REVOKE ALL ON FUNCTION public.stryven_try_parse_int(text,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_bigint(text,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_date(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_resolve_today(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_iso_week_key(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_canonical_core_task_points(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_build_default_state(date,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_count_total_quests(jsonb,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_perform_daily_rollover(jsonb,date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_apply_reward_and_streak(jsonb,date,bigint,bigint,bigint,boolean,boolean) FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
