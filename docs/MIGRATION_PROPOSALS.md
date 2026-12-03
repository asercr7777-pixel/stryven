# STRYVEN — Pre-Redesign SQL Migration Proposals

> **Safety Notice:** None of the SQL statements in this document have been executed from this container. Review against your live Supabase schema (`supabase_migrations.schema_migrations` and `information_schema`) before running in the Supabase SQL Editor. Always run pending migrations `20261114000000` through `20261119010000` in order before applying Proposal A.

---

## Proposal A — Streak Shield Daily Rollover Continuity (`20261203000000_fix_streak_shield_rollover.sql`)

### Root Cause
In `supabase/migrations/20261114020000_server_authoritative_user_state_anticheat.sql` and `supabase/migrations/20261119010000_security_blocker_remediation.sql`, `public.stryven_perform_daily_rollover(p_state jsonb, p_today date)` decrements `streakShield` when `v_diff = 2 AND v_shield > 0`, but leaves `lastActiveDate` at two days ago (`p_today - 2`). When `public.stryven_apply_reward_and_streak` subsequently runs on the user's first activity later that same day, it reads `lastActiveDate` again (`v_diff = 2`) with `v_shield` already decremented (`0` if they had `1` shield, or consumes a second shield if they held `>= 2`), resetting or double-charging the streak.

### Migration File
Committed in repository as pending migration #6:
- `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql`

### Compatibility & Security Guarantees
- **Non-destructive:** Uses `CREATE OR REPLACE FUNCTION public.stryven_perform_daily_rollover(jsonb, date)` without altering tables or modifying existing `user_state` rows.
- **Historical migration integrity:** Leaves `20261119010000_security_blocker_remediation.sql` untouched and builds cleanly on top of it.
- **Security parity:** Preserves `SET search_path = ''`, `VOLATILE`, and `REVOKE ALL ON FUNCTION public.stryven_perform_daily_rollover(jsonb, date) FROM PUBLIC, anon, authenticated;`.
- **Client parity:** Matches updated `reconcileDailyResetStreak` (`src/lib/streak.ts`) and `doDailyReset` (`src/store/useStore.ts`).

### Rollback Plan
Re-run the `CREATE OR REPLACE FUNCTION public.stryven_perform_daily_rollover(jsonb, date)` block (lines 697–770 + line 2093 `REVOKE`) from `supabase/migrations/20261119010000_security_blocker_remediation.sql`.

---

## Proposal B — Missing Training Tables (`public.workout_plans` & `public.syrox_user_exercises`)

### Investigation Summary
Static inspection of all repository SQL migrations (`20260801094443` through `20261203000000`), `src/lib/supabase.ts`, and `src/components/SixDayWorkout.tsx` confirms:
1. Neither `public.workout_plans` nor `public.syrox_user_exercises` has a `CREATE TABLE`, `ALTER TABLE`, or `CREATE POLICY` statement anywhere in `supabase/migrations/`.
2. `supabase/migrations/20261017170655_harden_anon_access_to_workout_rpcs.sql` and `20261023105903_revoke_legacy_syrox_complete_set_20261023.sql` reference legacy `public.syrox_*` RPCs (`syrox_start_session`, `syrox_save_session_state`, `syrox_finish_session`, `syrox_exercise_history`, `syrox_complete_set`), proving that legacy `syrox_*` training tables likely originated in the pre-`20260801` live database outside this Git migration snapshot.
3. `src/components/SixDayWorkout.tsx` queries both tables directly via the authenticated Supabase client:
   - **Read & Upsert (`public.workout_plans`)**:
     - `.from('workout_plans').select('days').eq('user_id', userId).maybeSingle()` (`SixDayWorkout.tsx:168`)
     - `.from('workout_plans').upsert({ user_id: userId, days: cloudDays, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })` (`SixDayWorkout.tsx:252-253`)
   - **Read-only legacy exercise fallback (`public.syrox_user_exercises`)**:
     - `.from('syrox_user_exercises').select('id,name,category').eq('user_id', userId)` (`SixDayWorkout.tsx:169`)

Because one or both tables may **already exist with live user data** in production, do **not** run blind `DROP TABLE` or conflicting constraints. First run the read-only inspection queries below in Supabase SQL Editor.

### Step 1 — Pre-Flight Live Schema Inspection (Read-Only)
```sql
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('workout_plans', 'syrox_user_exercises')
ORDER BY table_name, ordinal_position;

SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('workout_plans', 'syrox_user_exercises');

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('workout_plans', 'syrox_user_exercises');
```

### Step 2 — Reviewed Compatible Migration Proposal (Do Not Execute Blindly)

Apply only after reviewing Step 1 results. If `public.workout_plans` already exists without a `UNIQUE` index on `user_id`, verify there are zero duplicate `user_id` rows before creating `workout_plans_user_id_uniq`.

```sql
-- ============================================================================
-- Proposal B: Safe Provisioning & RLS Hardening for Training Split Persistence
-- ============================================================================

CREATE OR REPLACE FUNCTION public.stryven_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.stryven_touch_updated_at() FROM PUBLIC, anon, authenticated;

-- 1. Six-day workout plan table (used by SixDayWorkout.tsx select + upsert onConflict: 'user_id')
CREATE TABLE IF NOT EXISTS public.workout_plans (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  days jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- If public.workout_plans pre-existed with a separate `id` PK, ensure `days`,
-- `updated_at`, and a unique index on `user_id` exist so `onConflict: 'user_id'` works.
ALTER TABLE public.workout_plans
  ADD COLUMN IF NOT EXISTS days jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Only create a unique index if no primary/unique constraint already enforces user_id uniqueness.
-- (Check Step 1 output and resolve any pre-existing duplicate user_id rows first.)
CREATE UNIQUE INDEX IF NOT EXISTS workout_plans_user_id_uniq
  ON public.workout_plans (user_id);

DROP TRIGGER IF EXISTS trg_workout_plans_updated_at ON public.workout_plans;
CREATE TRIGGER trg_workout_plans_updated_at
  BEFORE UPDATE ON public.workout_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.stryven_touch_updated_at();

ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workout_plans FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workout_plans TO authenticated;

DROP POLICY IF EXISTS "select_own_workout_plans" ON public.workout_plans;
CREATE POLICY "select_own_workout_plans"
  ON public.workout_plans
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "insert_own_workout_plans" ON public.workout_plans;
CREATE POLICY "insert_own_workout_plans"
  ON public.workout_plans
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "update_own_workout_plans" ON public.workout_plans;
CREATE POLICY "update_own_workout_plans"
  ON public.workout_plans
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "delete_own_workout_plans" ON public.workout_plans;
CREATE POLICY "delete_own_workout_plans"
  ON public.workout_plans
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 2. Legacy custom exercise catalog fallback (read-only lookup in SixDayWorkout.tsx)
CREATE TABLE IF NOT EXISTS public.syrox_user_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'main',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS syrox_user_exercises_user_id_idx
  ON public.syrox_user_exercises (user_id);

ALTER TABLE public.syrox_user_exercises ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.syrox_user_exercises FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.syrox_user_exercises TO authenticated;

DROP POLICY IF EXISTS "select_own_syrox_user_exercises" ON public.syrox_user_exercises;
CREATE POLICY "select_own_syrox_user_exercises"
  ON public.syrox_user_exercises
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);
```

### Compatibility & Edge Cases
- **Preserves existing data:** Uses `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, and `CREATE UNIQUE INDEX IF NOT EXISTS`. Never drops or truncates existing rows.
- **Pre-existing `days` column type:** If Step 1 shows `workout_plans.days` already exists as `json` or `text`, `ADD COLUMN IF NOT EXISTS` safely preserves the column and `SixDayWorkout.tsx` lines `173–181` already parse both stringified JSON and arrays cleanly.
- **Duplicate `user_id` rows check (only if table pre-existed without uniqueness):** Before creating `workout_plans_user_id_uniq`, verify `SELECT user_id, count(*) FROM public.workout_plans GROUP BY 1 HAVING count(*) > 1;` returns `0` rows.

### Rollback Notes
- **If tables did not exist beforehand** and rollback is required:
  - Drop policies, trigger, and `workout_plans` / `syrox_user_exercises` tables only after confirming no production rows were created (`COUNT(*) = 0`).
- **If tables pre-existed beforehand**:
  - **Never** run `DROP TABLE`. Roll back only newly added policies/triggers/indexes (`DROP POLICY IF EXISTS ...`, `DROP TRIGGER IF EXISTS trg_workout_plans_updated_at ...`, `DROP INDEX IF EXISTS workout_plans_user_id_uniq`) and restore the prior policies captured in Step 1.
