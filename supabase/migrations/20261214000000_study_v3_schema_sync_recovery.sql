-- ==============================================================================
-- STRYVEN Forward Recovery Migration: Study V3 schema + sync triggers + profile
-- preference convergence.
--
-- IMPORTANT: The live database already has newer server-authoritative
-- dispatch_stryven_action and stryven_build_default_state functions from later
-- applied migrations. Do NOT replay the older 20261209000000 migration in full:
-- that file would replace those newer RPC implementations.
--
-- This migration intentionally carries forward only the still-missing additive
-- schema, updated_at triggers, Realtime coverage, workout_plans.created_at,
-- and the reviewed save_user_preferences profile-sync convergence.
-- Existing user rows are preserved. A pre-migration row snapshot exists in
-- stryven_pre_study_v3_backup_20261213.
-- ==============================================================================
-- ==============================================================================
-- STRYVEN Additive Migration: Study V3 (Tasks + Revisions + Extended Subjects)
-- & Cross-Device Synchronization (Updated Timestamps + Supabase Realtime Publication)
-- Safe additive migration (review manually before applying to production DB).
-- ==============================================================================

-- 1. Ensure workout_plans tracks updated_at for Last-Write-Wins cross-device sync
ALTER TABLE IF EXISTS public.workout_plans
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. Extend study_subjects with description, priority, target_date, and sort_order
ALTER TABLE IF EXISTS public.study_subjects
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS target_date date,
  ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'study_subjects'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'study_subjects_priority_check'
  ) THEN
    ALTER TABLE public.study_subjects
      ADD CONSTRAINT study_subjects_priority_check CHECK (priority IN ('low', 'medium', 'high'));
  END IF;
END
$$;

-- 3. Study Tasks table (owner-scoped CRUD with cross-device sync)
CREATE TABLE IF NOT EXISTS public.study_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.study_subjects(id) ON DELETE SET NULL,
  local_id text,
  title text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (pg_catalog.char_length(description) <= 1000),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  due_date date,
  estimated_minutes int NOT NULL DEFAULT 30 CHECK (estimated_minutes BETWEEN 5 AND 600),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_tasks_user_local_uniq UNIQUE (user_id, local_id)
);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_due ON public.study_tasks(user_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_study_tasks_subject ON public.study_tasks(user_id, subject_id);

ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_study_tasks" ON public.study_tasks;
CREATE POLICY "select_own_study_tasks" ON public.study_tasks FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_study_tasks" ON public.study_tasks;
CREATE POLICY "insert_own_study_tasks" ON public.study_tasks FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_study_tasks" ON public.study_tasks;
CREATE POLICY "update_own_study_tasks" ON public.study_tasks FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_study_tasks" ON public.study_tasks;
CREATE POLICY "delete_own_study_tasks" ON public.study_tasks FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.study_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_tasks TO authenticated;

-- 4. Study Revisions table (scheduled review system, truth-only review dates & counts)
CREATE TABLE IF NOT EXISTS public.study_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.study_subjects(id) ON DELETE SET NULL,
  local_id text,
  topic text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(topic)) BETWEEN 1 AND 120),
  notes text NOT NULL DEFAULT '' CHECK (pg_catalog.char_length(notes) <= 1000),
  next_review_date date NOT NULL DEFAULT CURRENT_DATE,
  last_reviewed_at timestamptz,
  review_count int NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_revisions_user_local_uniq UNIQUE (user_id, local_id)
);

CREATE INDEX IF NOT EXISTS idx_study_revisions_user_due ON public.study_revisions(user_id, next_review_date);
CREATE INDEX IF NOT EXISTS idx_study_revisions_subject ON public.study_revisions(user_id, subject_id);

ALTER TABLE public.study_revisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_study_revisions" ON public.study_revisions;
CREATE POLICY "select_own_study_revisions" ON public.study_revisions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_study_revisions" ON public.study_revisions;
CREATE POLICY "insert_own_study_revisions" ON public.study_revisions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_study_revisions" ON public.study_revisions;
CREATE POLICY "update_own_study_revisions" ON public.study_revisions FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_study_revisions" ON public.study_revisions;
CREATE POLICY "delete_own_study_revisions" ON public.study_revisions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.study_revisions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_revisions TO authenticated;

-- 5. Enable Supabase Realtime publication for live cross-device synchronization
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


-- 2. Add server-authoritative updated_at triggers for all synced collections.
-- The preference/workout migration below also reasserts the workout_plans trigger.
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

-- ==============================================================================
-- STRYVEN Recovery & Integrity Convergence Migration (20261210000000)
-- Safe additive & idempotent migration:
--   1. Defines missing CREATE TABLE IF NOT EXISTS public.workout_plans + strict owner RLS + grants + trigger.
--   2. Converges save_user_preferences to atomically mirror avatar, avatar_color, banner_color,
--      name_color, and theme into public.profiles alongside user_state (no client-side unawaited upserts).
--   3. Ensures supabase_realtime publication coverage & reloads PostgREST schema cache.
-- Preserves all existing user data, accounts, XP, ranks, quests, study records, and workouts.
-- ==============================================================================

-- 1. Ensure public.workout_plans exists with full owner-scoped RLS and least-privilege grants
CREATE TABLE IF NOT EXISTS public.workout_plans (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  days jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.workout_plans
  ADD COLUMN IF NOT EXISTS days jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_workout_plans" ON public.workout_plans;
CREATE POLICY "select_own_workout_plans" ON public.workout_plans FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_workout_plans" ON public.workout_plans;
CREATE POLICY "insert_own_workout_plans" ON public.workout_plans FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_workout_plans" ON public.workout_plans;
CREATE POLICY "update_own_workout_plans" ON public.workout_plans FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_workout_plans" ON public.workout_plans;
CREATE POLICY "delete_own_workout_plans" ON public.workout_plans FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.workout_plans FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workout_plans TO authenticated;

-- 2. Ensure touch_updated_at trigger function and workout_plans trigger exist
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

DROP TRIGGER IF EXISTS trg_workout_plans_touch_updated_at ON public.workout_plans;
CREATE TRIGGER trg_workout_plans_touch_updated_at
  BEFORE UPDATE ON public.workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.stryven_touch_updated_at();

-- 3. Converge save_user_preferences to sync cosmetic profile fields atomically into public.profiles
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
  v_daily_study_min int;
  v_weekly_study_min int;
  v_profile_cosmetics_dirty boolean := false;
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
      v_profile_cosmetics_dirty := true;

    ELSIF v_key IN ('avatarColor', 'bannerColor') AND jsonb_typeof(v_val) = 'string' THEN
      IF (v_val #>> '{}') ~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$' THEN
        v_state := jsonb_set(v_state, ARRAY[v_key], v_val, true);
        v_profile_cosmetics_dirty := true;
      END IF;

    ELSIF v_key = 'nameColor' AND (jsonb_typeof(v_val) = 'string' OR v_val = 'null'::jsonb) THEN
      IF v_val = 'null'::jsonb OR (v_val #>> '{}') = '' THEN
        v_state := jsonb_set(v_state, '{nameColor}', '""'::jsonb, true);
        v_profile_cosmetics_dirty := true;
      ELSIF (v_val #>> '{}') ~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$' THEN
        v_state := jsonb_set(v_state, '{nameColor}', v_val, true);
        v_profile_cosmetics_dirty := true;
      END IF;

    ELSIF v_key = 'theme' AND jsonb_typeof(v_val) = 'string' THEN
      IF (v_val #>> '{}') IN ('forge','void','nexus','shogun','titan','rogue','eclipse','overdrive') THEN
        v_state := jsonb_set(v_state, '{theme}', v_val, true);
        v_profile_cosmetics_dirty := true;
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

    ELSIF v_key = 'studyGoals' AND jsonb_typeof(v_val) = 'object' THEN
      v_daily_study_min := GREATEST(5, LEAST(720, public.stryven_try_parse_int(v_val->>'dailyTargetMinutes', 60)));
      v_weekly_study_min := GREATEST(15, LEAST(5040, public.stryven_try_parse_int(v_val->>'weeklyTargetMinutes', 300)));
      v_state := jsonb_set(
        v_state,
        '{studyGoals}',
        jsonb_build_object('dailyTargetMinutes', v_daily_study_min, 'weeklyTargetMinutes', v_weekly_study_min),
        true
      );
      INSERT INTO public.study_goals (user_id, daily_target_minutes, weekly_target_minutes, updated_at)
      VALUES (v_uid, v_daily_study_min, v_weekly_study_min, now())
      ON CONFLICT (user_id) DO UPDATE SET
        daily_target_minutes = EXCLUDED.daily_target_minutes,
        weekly_target_minutes = EXCLUDED.weekly_target_minutes,
        updated_at = now();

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

  IF v_profile_cosmetics_dirty THEN
    UPDATE public.profiles
    SET
      avatar = COALESCE(NULLIF(BTRIM(v_state->>'avatar'), ''), avatar),
      avatar_color = COALESCE(NULLIF(BTRIM(v_state->>'avatarColor'), ''), avatar_color),
      banner_color = COALESCE(NULLIF(BTRIM(v_state->>'bannerColor'), ''), banner_color),
      name_color = COALESCE(v_state->>'nameColor', name_color),
      theme = COALESCE(NULLIF(BTRIM(v_state->>'theme'), ''), theme)
    WHERE id = v_uid;

    IF NOT FOUND THEN
      v_username := COALESCE(NULLIF(BTRIM(v_state->>'username'), ''), 'Hunter-' || left(replace(v_uid::text, '-', ''), 6));
      IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE lower(username) = lower(v_username) AND id <> v_uid
      ) THEN
        v_username := 'Hunter-' || left(replace(v_uid::text, '-', ''), 12);
      END IF;
      INSERT INTO public.profiles (id, username, avatar, avatar_color, banner_color, name_color, theme)
      VALUES (
        v_uid,
        v_username,
        COALESCE(NULLIF(BTRIM(v_state->>'avatar'), ''), '🐺'),
        COALESCE(NULLIF(BTRIM(v_state->>'avatarColor'), ''), '#7c3aed'),
        COALESCE(NULLIF(BTRIM(v_state->>'bannerColor'), ''), '#1e1b4b'),
        COALESCE(v_state->>'nameColor', ''),
        COALESCE(NULLIF(BTRIM(v_state->>'theme'), ''), 'void')
      )
      ON CONFLICT (id) DO UPDATE SET
        avatar = EXCLUDED.avatar,
        avatar_color = EXCLUDED.avatar_color,
        banner_color = EXCLUDED.banner_color,
        name_color = EXCLUDED.name_color,
        theme = EXCLUDED.theme;
    END IF;
  END IF;

  UPDATE public.user_state
  SET state = v_state, updated_at = now()
  WHERE user_id = v_uid
  RETURNING state INTO v_state;

  RETURN v_state;
END;
$$;

REVOKE ALL ON FUNCTION public.save_user_preferences(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_user_preferences(jsonb, text) TO authenticated;

-- 4. Re-assert Realtime publication coverage across synced tables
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

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
