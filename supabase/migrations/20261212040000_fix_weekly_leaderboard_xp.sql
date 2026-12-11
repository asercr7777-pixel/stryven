-- Correct weekly leaderboard aggregation: today's XP is already represented
-- in dailyXp and must not be counted again from today's history snapshot.
CREATE OR REPLACE FUNCTION public.sync_my_leaderboard_entry(p_today_key text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_state jsonb;
  v_today date := public.stryven_resolve_today(p_today_key);
  v_week_start date;
  v_week_xp bigint := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT state INTO v_state FROM public.user_state WHERE user_id = v_uid;
  IF v_state IS NULL THEN RETURN false; END IF;

  IF COALESCE((v_state->'privacy'->>'showOnLeaderboard')::boolean, true) = false THEN
    DELETE FROM public.leaderboard WHERE user_id = v_uid;
    RETURN true;
  END IF;

  PERFORM public.sync_leaderboard_row(v_uid);
  v_week_start := date_trunc('week', v_today)::date;

  SELECT COALESCE(SUM(GREATEST(0, public.stryven_try_parse_bigint(h->>'xpGained',0))),0)
    INTO v_week_xp
  FROM jsonb_array_elements(COALESCE(v_state->'history','[]'::jsonb)) h
  WHERE public.stryven_try_parse_date(h->>'date') BETWEEN v_week_start AND (v_today - 1);

  v_week_xp := v_week_xp + GREATEST(0, public.stryven_try_parse_bigint(v_state->>'dailyXp',0));

  UPDATE public.leaderboard
  SET weekly_xp = v_week_xp,
      week_key = public.stryven_iso_week_key(v_today),
      best_streak = GREATEST(0, public.stryven_try_parse_int(v_state->>'bestStreak',0)),
      updated_at = now()
  WHERE user_id = v_uid;
  RETURN true;
END;
$$;
NOTIFY pgrst, 'reload schema';
