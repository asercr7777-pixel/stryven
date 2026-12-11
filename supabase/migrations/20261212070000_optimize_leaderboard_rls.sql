-- Avoid per-row auth.uid() evaluation in owner-scoped leaderboard policies.
DROP POLICY IF EXISTS auth_delete_leaderboard ON public.leaderboard;
CREATE POLICY auth_delete_leaderboard ON public.leaderboard
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS auth_insert_leaderboard ON public.leaderboard;
CREATE POLICY auth_insert_leaderboard ON public.leaderboard
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS auth_update_leaderboard ON public.leaderboard;
CREATE POLICY auth_update_leaderboard ON public.leaderboard
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
