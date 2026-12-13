-- Preserve the server-authoritative progression engine, but prevent retired
-- Story Mode and Challenges commands from being invoked through the generic RPC.
-- The renamed implementation is private by ACL; the public wrapper preserves
-- the original PostgREST function name, argument names, defaults and return type.
ALTER FUNCTION public.dispatch_stryven_action(text, jsonb, text)
  RENAME TO dispatch_stryven_action_internal;

REVOKE ALL ON FUNCTION public.dispatch_stryven_action_internal(text, jsonb, text)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.dispatch_stryven_action(
  p_action text,
  p_payload jsonb DEFAULT '{}'::jsonb,
  p_today_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_action IN (
    'claim_boss_challenge',
    'claim_daily_challenge',
    'claim_weekly_mission',
    'complete_story_mission'
  ) THEN
    RAISE EXCEPTION 'This progression action has been retired'
      USING ERRCODE = '22023';
  END IF;

  RETURN public.dispatch_stryven_action_internal(p_action, p_payload, p_today_key);
END;
$function$;

REVOKE ALL ON FUNCTION public.dispatch_stryven_action(text, jsonb, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_stryven_action(text, jsonb, text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
