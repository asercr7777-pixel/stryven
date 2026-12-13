-- Preserve Streak Shield continuity in the current reliable daily rollover.
-- The older 20261203000000 patch was superseded by 20261212020000, which kept
-- shield consumption but did not advance lastActiveDate. Apply only that
-- missing state transition; retain the newer history and daily-reset logic.
DO $migration$
DECLARE
  v_def text;
  v_old text;
  v_new text;
  v_marker text := $$jsonb_set(v_state,'{lastActiveDate}',to_jsonb(to_char(p_today-1,'YYYY-MM-DD')),true)$$;
BEGIN
  SELECT pg_get_functiondef('public.stryven_perform_daily_rollover(jsonb,date)'::regprocedure)
    INTO v_def;

  v_old := $old$
      IF p_today-v_last_active = 2 AND v_shield > 0 THEN
        v_shield := v_shield-1;
      ELSE
        v_streak := 0;
      END IF;
$old$;

  v_new := $new$
      IF p_today-v_last_active = 2 AND v_shield > 0 THEN
        v_shield := v_shield-1;
        v_state := jsonb_set(v_state,'{lastActiveDate}',to_jsonb(to_char(p_today-1,'YYYY-MM-DD')),true);
      ELSE
        v_streak := 0;
      END IF;
$new$;

  IF position(v_old in v_def) > 0 THEN
    v_def := replace(v_def, v_old, v_new);
    EXECUTE v_def;
  ELSIF position(v_marker in v_def) = 0 THEN
    RAISE EXCEPTION 'Expected Streak Shield rollover block not found; migration aborted.';
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';
