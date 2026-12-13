-- Production-only snapshot was created directly in Supabase before the
-- 2026-12-13 STRYVEN recovery. The remote migration ledger records this version.
-- This no-op placeholder keeps local migration version history aligned.
-- Fresh environments do not need this production data snapshot.
DO $$
BEGIN
  RAISE NOTICE 'Production-only STRYVEN pre-recovery snapshot already exists in the live project.';
END
$$;
