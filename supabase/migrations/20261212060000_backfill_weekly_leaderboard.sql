-- Backfill derived weekly leaderboard fields for existing accounts.
WITH ranked AS (
  SELECT
    us.user_id,
    public.stryven_iso_week_key((now() AT TIME ZONE 'Africa/Cairo')::date) AS week_key,
    COALESCE((
      SELECT SUM(GREATEST(0,public.stryven_try_parse_bigint(h->>'xpGained',0)))
      FROM jsonb_array_elements(COALESCE(us.state->'history','[]'::jsonb)) h
      WHERE public.stryven_try_parse_date(h->>'date')
        BETWEEN date_trunc('week',(now() AT TIME ZONE 'Africa/Cairo')::date)::date
            AND ((now() AT TIME ZONE 'Africa/Cairo')::date - 1)
    ),0)
    + CASE WHEN us.state->>'lastDailyResetDate'=to_char((now() AT TIME ZONE 'Africa/Cairo')::date,'YYYY-MM-DD')
        THEN GREATEST(0,public.stryven_try_parse_bigint(us.state->>'dailyXp',0)) ELSE 0 END AS weekly_xp,
    GREATEST(0,public.stryven_try_parse_int(us.state->>'bestStreak',0)) AS best_streak
  FROM public.user_state us
)
UPDATE public.leaderboard l
SET weekly_xp = ranked.weekly_xp,
    week_key = ranked.week_key,
    best_streak = ranked.best_streak,
    updated_at = now()
FROM ranked
WHERE l.user_id = ranked.user_id;
