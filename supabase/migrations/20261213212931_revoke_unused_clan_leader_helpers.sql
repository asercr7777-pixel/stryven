-- These two legacy leader-check helpers are only called internally by
-- SECURITY DEFINER clan routines. They are not RLS policy dependencies and
-- are not called by the active client application.
REVOKE ALL ON FUNCTION public.is_clan_leader(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_clan_leader_exact(uuid) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
