-- Remove a stale Main Quest storage cap reintroduced by the Study preference
-- convergence migration. Main Quests have no count limit; payload size, ID
-- validation, and the independent daily XP cap remain enforced.
DO $migration$
DECLARE
  v_def text;
  v_old text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef('public.save_user_preferences(jsonb,text)'::regprocedure)
    INTO v_def;

  v_old := $old$
      IF jsonb_array_length(v_val) > 20 THEN
        RAISE EXCEPTION 'Main quest limit exceeded (20 max)' USING ERRCODE = '22023';
      END IF;
$old$;

  v_new := $new$
      -- Main Quests are unlimited. Payload and per-item validation remain enforced.
$new$;

  IF position(v_old in v_def) > 0 THEN
    v_def := replace(v_def, v_old, v_new);
    EXECUTE v_def;
  ELSIF position('Main quest limit exceeded (20 max)' in v_def) > 0 THEN
    RAISE EXCEPTION 'Main Quest storage cap found but did not match the reviewed migration block; migration aborted.';
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';
