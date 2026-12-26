-- Keep the existing public RPC contract while removing SECURITY DEFINER
-- implementations from the PostgREST-exposed public schema.
--
-- The original function OIDs are moved into the non-exposed private schema.
-- Existing RLS policies that depend on the clan helper OIDs continue to use
-- the hardened implementations. Public functions below become invoker wrappers.
-- Do not add the private schema to Supabase's exposed API schemas.

CREATE SCHEMA IF NOT EXISTS private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
COMMENT ON SCHEMA private IS
  'Internal STRYVEN database implementations. Keep this schema out of PostgREST exposed schemas.';

ALTER FUNCTION public.can_manage_clan(uuid) SET SCHEMA private;
ALTER FUNCTION public.dispatch_stryven_action(text, jsonb, text) SET SCHEMA private;
ALTER FUNCTION public.ensure_personal_elements() SET SCHEMA private;
ALTER FUNCTION public.hide_my_leaderboard_entry() SET SCHEMA private;
ALTER FUNCTION public.is_clan_manager(uuid) SET SCHEMA private;
ALTER FUNCTION public.is_clan_member(uuid) SET SCHEMA private;
ALTER FUNCTION public.record_personal_rule_completion(uuid, text, timestamptz) SET SCHEMA private;
ALTER FUNCTION public.reverse_personal_rule_completion(uuid, text, text) SET SCHEMA private;
ALTER FUNCTION public.save_user_preferences(jsonb, text) SET SCHEMA private;
ALTER FUNCTION public.sync_my_leaderboard_entry(text) SET SCHEMA private;

-- Public API wrappers are SECURITY INVOKER and preserve names, argument names,
-- defaults, and return types expected by the existing STRYVEN client.
CREATE FUNCTION public.can_manage_clan(p_clan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.can_manage_clan(p_clan_id);
$function$;

CREATE FUNCTION public.dispatch_stryven_action(
  p_action text,
  p_payload jsonb DEFAULT '{}'::jsonb,
  p_today_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.dispatch_stryven_action(p_action, p_payload, p_today_key);
$function$;

CREATE FUNCTION public.ensure_personal_elements()
RETURNS SETOF public.personal_elements
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT * FROM private.ensure_personal_elements();
$function$;

CREATE FUNCTION public.hide_my_leaderboard_entry()
RETURNS boolean
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.hide_my_leaderboard_entry();
$function$;

CREATE FUNCTION public.is_clan_manager(target_clan uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.is_clan_manager(target_clan);
$function$;

CREATE FUNCTION public.is_clan_member(target_clan uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.is_clan_member(target_clan);
$function$;

CREATE FUNCTION public.record_personal_rule_completion(
  p_rule_id uuid,
  p_idempotency_key text,
  p_completed_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.record_personal_rule_completion(
    p_rule_id,
    p_idempotency_key,
    p_completed_at
  );
$function$;

CREATE FUNCTION public.reverse_personal_rule_completion(
  p_completion_id uuid,
  p_reason text DEFAULT NULL::text,
  p_idempotency_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.reverse_personal_rule_completion(
    p_completion_id,
    p_reason,
    p_idempotency_key
  );
$function$;

CREATE FUNCTION public.save_user_preferences(
  p_patch jsonb DEFAULT '{}'::jsonb,
  p_today_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.save_user_preferences(p_patch, p_today_key);
$function$;

CREATE FUNCTION public.sync_my_leaderboard_entry(
  p_today_key text DEFAULT NULL::text
)
RETURNS boolean
LANGUAGE sql
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT private.sync_my_leaderboard_entry(p_today_key);
$function$;

-- Remove implicit/default access, then grant only the established application roles.
REVOKE ALL ON FUNCTION public.can_manage_clan(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.dispatch_stryven_action(text, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.ensure_personal_elements() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.hide_my_leaderboard_entry() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_clan_manager(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.is_clan_member(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_personal_rule_completion(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.reverse_personal_rule_completion(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_user_preferences(jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.sync_my_leaderboard_entry(text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.can_manage_clan(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.dispatch_stryven_action(text, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ensure_personal_elements() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hide_my_leaderboard_entry() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_clan_manager(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_clan_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_personal_rule_completion(uuid, text, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reverse_personal_rule_completion(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_user_preferences(jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sync_my_leaderboard_entry(text) TO authenticated, service_role;

-- Private implementations remain callable by signed-in requests and service jobs,
-- but cannot be called by anonymous roles. PostgREST must not expose this schema.
REVOKE ALL ON FUNCTION private.can_manage_clan(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.dispatch_stryven_action(text, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.ensure_personal_elements() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.hide_my_leaderboard_entry() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_clan_manager(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_clan_member(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.record_personal_rule_completion(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.reverse_personal_rule_completion(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.save_user_preferences(jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.sync_my_leaderboard_entry(text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION private.can_manage_clan(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.dispatch_stryven_action(text, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.ensure_personal_elements() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.hide_my_leaderboard_entry() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_clan_manager(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_clan_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.record_personal_rule_completion(uuid, text, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.reverse_personal_rule_completion(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.save_user_preferences(jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.sync_my_leaderboard_entry(text) TO authenticated, service_role;
