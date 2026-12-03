-- Additive schema migration for STRYVEN Global Leaderboard Weekly Rankings & Streak Integrity.
-- Non-destructive and safe to run on top of existing leaderboard & user_state tables.
-- Security architecture: Authenticated clients NEVER receive direct INSERT or UPDATE grants
-- on public.leaderboard. All leaderboard writes occur exclusively through trusted server-side
-- SECURITY DEFINER RPCs (sync_my_leaderboard_entry) defined in 20261114010000.

ALTER TABLE public.leaderboard
  ADD COLUMN IF NOT EXISTS weekly_xp bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS week_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS best_streak int NOT NULL DEFAULT 0;

-- Enforce non-negative integrity constraints on leaderboard rows (NOT VALID avoids scanning
-- pre-existing historical rows under an exclusive table validation scan; trigger enforces on writes).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'leaderboard_xp_non_negative'
      AND conrelid = 'public.leaderboard'::regclass
  ) THEN
    ALTER TABLE public.leaderboard
      ADD CONSTRAINT leaderboard_xp_non_negative CHECK (xp >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'leaderboard_weekly_xp_non_negative'
      AND conrelid = 'public.leaderboard'::regclass
  ) THEN
    ALTER TABLE public.leaderboard
      ADD CONSTRAINT leaderboard_weekly_xp_non_negative CHECK (weekly_xp >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'leaderboard_streak_non_negative'
      AND conrelid = 'public.leaderboard'::regclass
  ) THEN
    ALTER TABLE public.leaderboard
      ADD CONSTRAINT leaderboard_streak_non_negative CHECK (streak >= 0 AND best_streak >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'leaderboard_level_positive'
      AND conrelid = 'public.leaderboard'::regclass
  ) THEN
    ALTER TABLE public.leaderboard
      ADD CONSTRAINT leaderboard_level_positive CHECK (level >= 1) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS leaderboard_weekly_xp_desc_idx
  ON public.leaderboard (week_key, weekly_xp DESC);

-- Re-assert RLS and strictly revoke direct INSERT/UPDATE from clients.
ALTER TABLE public.leaderboard ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.leaderboard FROM PUBLIC, anon;
REVOKE INSERT, UPDATE ON TABLE public.leaderboard FROM authenticated;
GRANT SELECT, DELETE ON TABLE public.leaderboard TO authenticated;

DROP POLICY IF EXISTS "anon_read_leaderboard" ON public.leaderboard;
DROP POLICY IF EXISTS "anon_upsert_leaderboard" ON public.leaderboard;
DROP POLICY IF EXISTS "anon_update_leaderboard" ON public.leaderboard;
DROP POLICY IF EXISTS "anon_delete_leaderboard" ON public.leaderboard;
DROP POLICY IF EXISTS "auth_insert_leaderboard" ON public.leaderboard;
DROP POLICY IF EXISTS "auth_update_leaderboard" ON public.leaderboard;

DROP POLICY IF EXISTS "auth_read_leaderboard" ON public.leaderboard;
CREATE POLICY "auth_read_leaderboard"
ON public.leaderboard FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "auth_delete_leaderboard" ON public.leaderboard;
CREATE POLICY "auth_delete_leaderboard"
ON public.leaderboard FOR DELETE
TO authenticated USING ((select auth.uid()) = user_id);
