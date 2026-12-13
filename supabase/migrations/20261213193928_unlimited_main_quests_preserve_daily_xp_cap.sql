-- Remove obsolete Main Quest count and 600 Base XP daily allowances.
-- Main Quests are unlimited; the independent server-side 10,000 XP daily cap remains.
-- Existing state, quest rows, completion history, and progression events are preserved.

DO $migration$
DECLARE
  v_def text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef('public.dispatch_stryven_action(text,jsonb,text)'::regprocedure)
    INTO v_def;

  v_old := $old$
    IF v_core_today_count >= 20 THEN
      RAISE EXCEPTION 'Daily core quest limit reached' USING ERRCODE = '42501';
    END IF;
    IF NOT v_is_canonical AND (v_noncanon_count >= 13 OR (v_noncanon_base_xp + v_task_points) > 600) THEN
      RAISE EXCEPTION 'Daily non-canonical main quest XP budget reached' USING ERRCODE = '42501';
    END IF;
$old$;
  v_new := $new$
    -- Main Quests are unlimited. The only daily progression ceiling is the
    -- server-enforced 10,000 XP cap in stryven_apply_reward_and_streak().
$new$;

  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Expected legacy Main Quest completion limits were not found; migration aborted.';
  END IF;
  v_def := replace(v_def, v_old, v_new);
  EXECUTE v_def;

  SELECT pg_get_functiondef('public.save_user_preferences(jsonb,text)'::regprocedure)
    INTO v_def;

  v_old := $old$
      IF jsonb_array_length(v_val) > 20 THEN
        RAISE EXCEPTION 'Main quest limit exceeded (20 max)' USING ERRCODE = '22023';
      END IF;
$old$;
  v_new := $new$
      -- No count limit for Main Quests. Payload and per-item validation remain enforced.
$new$;

  IF position(v_old in v_def) = 0 THEN
    RAISE EXCEPTION 'Expected legacy Main Quest storage limit was not found; migration aborted.';
  END IF;
  v_def := replace(v_def, v_old, v_new);
  EXECUTE v_def;
END
$migration$;
