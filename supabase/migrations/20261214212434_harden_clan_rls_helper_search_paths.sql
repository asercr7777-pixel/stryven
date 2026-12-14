-- Pin SECURITY DEFINER clan helper functions to an empty search_path.
-- All referenced relations and auth helpers are schema-qualified.
-- Existing EXECUTE grants are intentionally preserved because these helpers
-- are used by authenticated RLS policies.

CREATE OR REPLACE FUNCTION public.can_manage_clan(p_clan_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.clan_members
    WHERE clan_id = p_clan_id
      AND user_id = auth.uid()
      AND role IN ('leader', 'officer')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_clan_manager(target_clan uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.clan_members
    WHERE clan_id = target_clan
      AND user_id = auth.uid()
      AND role IN ('leader', 'officer')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_clan_member(target_clan uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.clan_members
    WHERE clan_id = target_clan
      AND user_id = auth.uid()
  );
$function$;
