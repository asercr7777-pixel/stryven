-- Keep owner-scoped policies init-plan friendly by evaluating auth.uid() once.
DROP POLICY IF EXISTS progression_events_select_own ON public.progression_events;
CREATE POLICY progression_events_select_own ON public.progression_events
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS select_own_study_subjects ON public.study_subjects;
CREATE POLICY select_own_study_subjects ON public.study_subjects
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS insert_own_study_subjects ON public.study_subjects;
CREATE POLICY insert_own_study_subjects ON public.study_subjects
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS update_own_study_subjects ON public.study_subjects;
CREATE POLICY update_own_study_subjects ON public.study_subjects
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS delete_own_study_subjects ON public.study_subjects;
CREATE POLICY delete_own_study_subjects ON public.study_subjects
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS select_own_study_sessions ON public.study_sessions;
CREATE POLICY select_own_study_sessions ON public.study_sessions
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS select_own_study_goals ON public.study_goals;
CREATE POLICY select_own_study_goals ON public.study_goals
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS insert_own_study_goals ON public.study_goals;
CREATE POLICY insert_own_study_goals ON public.study_goals
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS update_own_study_goals ON public.study_goals;
CREATE POLICY update_own_study_goals ON public.study_goals
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS delete_own_study_goals ON public.study_goals;
CREATE POLICY delete_own_study_goals ON public.study_goals
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);
NOTIFY pgrst, 'reload schema';
