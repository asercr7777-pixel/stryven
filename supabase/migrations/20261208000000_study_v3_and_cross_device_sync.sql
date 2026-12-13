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
