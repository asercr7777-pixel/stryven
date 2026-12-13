-- STRYVEN additive performance tune for Study and workout plan RLS.
-- Policy predicates are semantically identical; auth.uid() is evaluated once
-- per statement instead of once per candidate row.
-- Indexes cover the two Study subject foreign keys flagged by Supabase.

CREATE INDEX IF NOT EXISTS study_tasks_subject_id_idx
  ON public.study_tasks(subject_id);

CREATE INDEX IF NOT EXISTS study_revisions_subject_id_idx
  ON public.study_revisions(subject_id);

DROP POLICY IF EXISTS select_own_study_tasks ON public.study_tasks;
CREATE POLICY select_own_study_tasks ON public.study_tasks
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS insert_own_study_tasks ON public.study_tasks;
CREATE POLICY insert_own_study_tasks ON public.study_tasks
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS update_own_study_tasks ON public.study_tasks;
CREATE POLICY update_own_study_tasks ON public.study_tasks
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS delete_own_study_tasks ON public.study_tasks;
CREATE POLICY delete_own_study_tasks ON public.study_tasks
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS select_own_study_revisions ON public.study_revisions;
CREATE POLICY select_own_study_revisions ON public.study_revisions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS insert_own_study_revisions ON public.study_revisions;
CREATE POLICY insert_own_study_revisions ON public.study_revisions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS update_own_study_revisions ON public.study_revisions;
CREATE POLICY update_own_study_revisions ON public.study_revisions
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS delete_own_study_revisions ON public.study_revisions;
CREATE POLICY delete_own_study_revisions ON public.study_revisions
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS select_own_workout_plans ON public.workout_plans;
CREATE POLICY select_own_workout_plans ON public.workout_plans
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS insert_own_workout_plans ON public.workout_plans;
CREATE POLICY insert_own_workout_plans ON public.workout_plans
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS update_own_workout_plans ON public.workout_plans;
CREATE POLICY update_own_workout_plans ON public.workout_plans
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS delete_own_workout_plans ON public.workout_plans;
CREATE POLICY delete_own_workout_plans ON public.workout_plans
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

NOTIFY pgrst, 'reload schema';
