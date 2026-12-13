-- Retired clan action RPCs have no callers in the active application, no
-- database-function dependencies, and are not used by RLS policy expressions.
-- Keep clan membership/manager helper functions executable where required by
-- the legacy clan RLS policies; close only these unused mutation endpoints.
REVOKE ALL ON FUNCTION public.accept_join_request(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_join_request(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decline_join_request(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.join_clan(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kick_clan_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_clan(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_clan_member_role(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
