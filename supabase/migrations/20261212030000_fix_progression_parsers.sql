-- Fix regex escaping in numeric/date parsers. Use explicit digit classes to avoid
-- standard_conforming_strings / ARE backslash ambiguity.
CREATE OR REPLACE FUNCTION public.stryven_try_parse_int(p_value text, p_fallback integer DEFAULT 0)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) !~ '^-?[0-9]+$' THEN RETURN p_fallback; END IF;
  RETURN p_value::integer;
EXCEPTION WHEN OTHERS THEN RETURN p_fallback;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_try_parse_bigint(p_value text, p_fallback bigint DEFAULT 0)
RETURNS bigint LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) !~ '^-?[0-9]+$' THEN RETURN p_fallback; END IF;
  RETURN p_value::bigint;
EXCEPTION WHEN OTHERS THEN RETURN p_fallback;
END; $$;

CREATE OR REPLACE FUNCTION public.stryven_try_parse_date(p_value text)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN NULL; END IF;
  RETURN p_value::date;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END; $$;
NOTIFY pgrst, 'reload schema';
