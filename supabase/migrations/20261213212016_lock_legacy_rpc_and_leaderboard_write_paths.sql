-- Keep leaderboard mutations server-authoritative. The application uses
-- sync_my_leaderboard_entry() and hide_my_leaderboard_entry() RPCs.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.leaderboard FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.leaderboard TO authenticated;

DROP POLICY IF EXISTS auth_insert_leaderboard ON public.leaderboard;
DROP POLICY IF EXISTS auth_update_leaderboard ON public.leaderboard;
DROP POLICY IF EXISTS auth_delete_leaderboard ON public.leaderboard;

-- These legacy Syrox workout RPCs are no longer called by the current
-- Training implementation. The old exercise catalogue remains readable
-- where the migration/import path needs it; only direct RPC execution closes.
REVOKE ALL ON FUNCTION public.syrox_complete_set(uuid, uuid, integer, numeric, numeric, integer, numeric, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.syrox_complete_set(uuid, uuid, integer, numeric, numeric, integer, numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.syrox_exercise_history(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.syrox_finish_session(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.syrox_save_session_state(uuid, uuid, integer, text, timestamptz, boolean, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.syrox_start_session(uuid) FROM PUBLIC, anon, authenticated;

-- These routines are invoked internally by database-owned workflows, not
-- exposed as client RPCs.
REVOKE ALL ON FUNCTION public.create_default_clan_mission(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_clan_mission_progress(uuid, integer) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
