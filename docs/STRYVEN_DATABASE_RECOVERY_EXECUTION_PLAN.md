# STRYVEN — Database Recovery Execution Preparation Package

**Mode:** Strictly Preparation Only (ZERO SQL executed, ZERO migrations pushed, ZERO production records altered)  
**Target Supabase Project Ref:** `qpjnxqrkyrfhxvadvhmv`  
**Target Endpoint:** `https://qpjnxqrkyrfhxvadvhmv.supabase.co`  
**Forensic Baseline Reference:** `docs/STRYVEN_REMOTE_DATABASE_FORENSIC_REPORT.md`  
**Scope:** Individual migration audit (`20261114000000` through `20261210000000`), prerequisite dependency audit (`20260801*`–`20261030*`), `workout_plans` deep preservation strategy, SQL hazard matrix, chronological separated SQL scripts (Schema / Security / Data), pre-flight & post-migration verification queries, and non-destructive rollback plan.

---

## 1. Executive Summary & Critical Operating Rules

Live read-only verification (`docs/STRYVEN_REMOTE_DATABASE_FORENSIC_REPORT.md`) confirmed that remote Supabase project **`qpjnxqrkyrfhxvadvhmv`** holds an older, partially out-of-band baseline (`profiles`, `user_state`, `leaderboard`, `workout_sessions`, `shadow_army_state`, plus pre-snapshot `workout_plans`, `syrox_user_exercises`, `clans`, `clan_members`, `clan_history`), while **all 10 modern progression, anti-cheat, leaderboard, Study V2/V3, and recovery migrations (`20261114000000` through `20261210000000`) are unapplied remotely**.

That schema lag directly causes the live application failures:
- `[dispatch:daily_reset]` -> `PGRST202`: `public.dispatch_stryven_action(p_action, p_payload, p_today_key)` missing (and dependencies `public.progression_events` `PGRST205`, `user_state.progression_epoch` `42703` missing).
- `[syncLeaderboard]` -> `PGRST202`: `public.sync_my_leaderboard_entry(p_today_key)` missing (and dependencies `leaderboard.weekly_xp`, `week_key`, `best_streak` `42703` missing).
- Cloud Study V2/V3 sync failures (`study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, `study_sessions` -> `PGRST205`).
- Training split (`workout_plans`) missing `created_at` (`42703`), `trg_workout_plans_touch_updated_at`, Realtime publication coverage, and unverified `PRIMARY KEY` / `UNIQUE` index on `user_id`.

### Non-Negotiable Execution Rules
1. **NEVER run blanket `supabase db push`:** `supabase/migrations/20260801094509_create_auth_profiles_and_state.sql` line 144 executes `DROP TABLE IF EXISTS leaderboard;`. Applying earlier migrations blindly would destroy live leaderboard data or fail on existing policies (`20261030105248`).
2. **Execute ONLY as `postgres` (Supabase SQL Editor / owner connection):** All `SECURITY DEFINER` RPCs and triggers inherit the privileges of their owner, and `ALTER PUBLICATION supabase_realtime` / `ALTER TABLE` require owner privileges.
3. **Never skip pre-flight inspection or backups:** Because `pg_catalog`, `pg_policies`, `pg_constraint`, and `supabase_migrations.schema_migrations` were inaccessible from the read-only client container, **Section 5 Pre-Flight Queries must be run first** before executing Step 1.
4. **Never drop existing tables to fix drift:** Every pre-existing row in `profiles`, `user_state`, `leaderboard`, `workout_sessions`, `workout_plans`, `shadow_army_state`, `syrox_user_exercises`, and `clans*` must be preserved.

---

## 2. Complete Prerequisite & Migration Dependency Matrix

### 2.1 Prerequisite Migrations (`20260801094443` – `20261030105248`)

| Timestamp & File | Purpose | Remote Status (Forensic Report) | Recovery Action & Dependency Impact |
|---|---|---|---|
| `20260801094443_create_leaderboard.sql` | Initial `device_id`-keyed `leaderboard` | Superseded by `20260801094509` | **SKIP.** |
| `20260801094509_create_auth_profiles_and_state.sql` | Creates `profiles`, `user_state`, `workout_sessions`, `leaderboard` (`user_id` PK) | **Applied remotely** (`200 []` on all 4) | **DO NOT RE-RUN** (`DROP TABLE IF EXISTS leaderboard;` at line 144). |
| `20260801094527_create_background_storage_bucket.sql` | Creates `backgrounds` bucket & 4 `storage.objects` policies | Unverified via REST | Verify `storage.buckets` & `pg_policies` in Step 0. |
| `20260801094541_security_fixes_rls_and_constraints.sql` | Adds `profiles_username_unique_key`, `update_own_workouts` policy, MIME checks on `backgrounds` | Unverified via REST | **CRITICAL PREREQUISITE:** `profiles_username_unique_key` is assumed by `20261119000000` (`handle_new_user`) and `save_user_preferences`. Verify in Step 0! |
| `20260801094551_remove_backgrounds_public_read_policy.sql` | Drops `backgrounds_public_read` on `storage.objects` | Unverified via REST | Verify absent in Step 0 (`pg_policies`). |
| `20260802160215_fix_background_storage_select_policy.sql` | Adds `backgrounds_select_own` on `storage.objects` | Unverified via REST | Verify present in Step 0 (`pg_policies`). |
| `20260804225441_create_profile_trigger.sql` | Creates `handle_new_user()` + `on_auth_user_created` trigger on `auth.users` | Unverified via REST | **CRITICAL PREREQUISITE:** `20261119000000` & `20261119010000` only replace the *function* (`CREATE OR REPLACE FUNCTION`), not the *trigger*. Step 0 must confirm `on_auth_user_created` exists on `auth.users` (remediation provided if missing). |
| `20260805002159_create_reminders_and_notification_settings.sql` | `reminders`, `notification_settings` tables | **Missing remotely** (`404 PGRST205`) | **SKIP intentionally.** Feature removed from app; zero modern dependencies. |
| `20260805002511_create_notification_cron_schedule.sql` | Enables `pg_cron`/`pg_net` & schedules HTTP job | Missing / orphaned | **SKIP intentionally.** Would fire unwanted `pg_cron` requests to unused Edge Function. |
| `20260805005111_add_timezone_columns.sql` | Adds `timezone` to `notification_settings`, `reminders`, `profiles` | **Missing remotely** (`400 42703`) | **SKIP intentionally.** No client or modern RPC reads `profiles.timezone`. |
| `20261017170655_harden_anon_access_to_workout_rpcs.sql` | Revokes `anon` execute on legacy `syrox_*` RPCs | Unverified via REST | Audit `pg_proc` ACLs in Step 0; apply separately only if legacy functions exist and still allow `anon`. |
| `20261017170932_restrict_direct_clan_score_refresh.sql` | Revokes `refresh_clan_season_score(uuid)` from `authenticated` | Unverified via REST | Audit `pg_proc` ACLs in Step 0 (`clans` exists remotely). |
| `20261017172815_harden_leave_clan_membership_check.sql` | Hardens `leave_clan(uuid)` | Unverified via REST | Audit `pg_proc` in Step 0 (`clans`/`clan_members` exist remotely). |
| `20261023104904_harden_leaderboard_rls_20261023.sql` | Drops `anon_*` leaderboard policies; creates `auth_*` policies | Unverified via REST | Superseded by `20261114000000` (which drops `anon_*`, `auth_insert_*`, `auth_update_*` and revokes writes). |
| `20261023105903_revoke_legacy_syrox_complete_set_20261023.sql` | Revokes 8-arg `syrox_complete_set` from `authenticated` | Unverified via REST | Audit `pg_proc` ACLs in Step 0. |
| `20261030103942_add_shadow_army_state_rpc.sql` | Old `save_shadow_army_state` writing to `user_state` | Superseded | **SKIP.** Superseded by `20261030105248` and revoked by `20261119010000`. |
| `20261030105248_create_shadow_army_state_table.sql` | `shadow_army_state` table + RLS + `save_shadow_army_state` | **Applied remotely** (`401 42501`) | **DO NOT RE-RUN** (`CREATE POLICY` without `DROP POLICY IF EXISTS` would error). `20261119010000` conditionally revokes `save_shadow_army_state`. |

### 2.2 Target Recovery Migrations DAG (`20261114000000` – `20261210000000`)

Strict chronological order is mandatory because downstream scripts rely on upstream DDL and function signatures:

```text
Pre-Flight Checks & Backups (Section 5) + workout_plans PK/Unique Verification (Section 4)
  │
  ▼
[1] 20261114000000_leaderboard_weekly_and_streak_integrity.sql
  │   Adds leaderboard(weekly_xp, week_key, best_streak), 4 CHECKs (NOT VALID), revokes anon & client INSERT/UPDATE.
  ▼
[2] 20261114010000_leaderboard_and_state_integrity_hardening.sql
  │   Requires [1] columns. Creates 5 stryven_* parsers/helpers, 2 progression triggers,
  │   sync_my_leaderboard_entry, hide_my_leaderboard_entry, 2 CHECKs (NOT VALID).
  ▼
[3] 20261114020000_server_authoritative_user_state_anticheat.sql
  │   Requires [2] helpers. Creates progression_events, user_state.progression_epoch,
  │   REVOKES direct writes on user_state & workout_sessions (+ anon), creates 6 more stryven_* helpers,
  │   save_user_preferences, dispatch_stryven_action.
  ▼
[4] 20261119000000_handle_new_user_username_conflict_and_guards.sql
  │   Requires profiles_username_unique_key (20260801094541). Replaces handle_new_user().
  │   (Requires on_auth_user_created trigger from 20260804225441.)
  ▼
[5] 20261119010000_security_blocker_remediation.sql
  │   HARD DEPENDENCY on [1],[2],[3] (runs ALTER FUNCTION on all 8 helpers created in [2]+[3],
  │   and references progression_events + leaderboard columns + progression_epoch).
  │   DATA TRANSFORMATION: scrubs invalid leaderboard background/avatar URLs.
  ▼
[6] 20261203000000_fix_streak_shield_rollover.sql
  │   Requires [3]/[5] stryven_perform_daily_rollover. Fixes lastActiveDate advancement on shield consumption.
  ▼
[7] 20261206000000_study_system_and_leaderboard_convergence.sql
  │   Requires [3]/[5]. Creates study_subjects, study_sessions, study_goals; extends save_user_preferences
  │   (studyGoals) & dispatch_stryven_action (complete_study_session, SS_SHADOW_DARK 'abyss').
  ▼
[8] 20261208000000_study_v3_and_cross_device_sync.sql
  │   Requires [7] (study_subjects FK + study_goals). Alters workout_plans & study_subjects;
  │   creates study_tasks & study_revisions; adds 9 tables to supabase_realtime.
  ▼
[9] 20261209000000_sync_study_xp_and_convergence.sql
  │   Requires [7]+[8] (study_subjects, study_sessions, study_tasks, study_revisions, study_goals) & [3]/[6].
  │   Updates default state, rollover (dailyStudyXp reset + shield fix), dispatch_stryven_action; adds updated_at triggers.
  ▼
[10] 20261210000000_recovery_integrity_convergence.sql
      Requires [7],[8],[9] + Section 4 workout_plans PK/Unique guard.
      Adds workout_plans.created_at + owner RLS + trigger, converges save_user_preferences to mirror cosmetics
      into profiles, re-asserts supabase_realtime & reloads PostgREST.
```

---

## 3. Forensic SQL Hazard Audit (`20261114000000` – `20261210000000`)

Every statement across all 10 pending migrations was audited for data deletion, schema drops, record overwrites, ownership changes, RLS/grant modifications, and constraint conflicts:

### 3.1 Statements That Delete Data
- **Migration-time data deletions:** **NONE** across all 10 files (`20261114000000`–`20261210000000`).
  - *(By contrast, prerequisite `20260801094509` line 144 has `DROP TABLE IF EXISTS leaderboard;` — must be excluded!)*
- **Runtime user-triggered deletions inside RPCs (preserved by design):**
  - `20261114010000` & `20261119010000`: `sync_my_leaderboard_entry` executes `DELETE FROM public.leaderboard WHERE user_id = v_uid;` **only** when `user_state.state->'privacy'->>'showOnLeaderboard' = 'false'`.
  - `20261114010000`: `hide_my_leaderboard_entry()` executes `DELETE FROM public.leaderboard WHERE user_id = v_uid;`.
  - `20261114020000` / `20261119010000` / `20261206000000` / `20261209000000`: `dispatch_stryven_action` branch `p_action = 'reset_my_progression'` executes `DELETE FROM public.workout_sessions WHERE user_id = v_uid;` (`20261114020000`+) and `DELETE FROM public.study_sessions WHERE user_id = v_uid;` (`20261206000000`+).

### 3.2 Statements That Drop Tables, Columns, Policies, or Triggers
- **`DROP TABLE` / `DROP COLUMN`:** **NONE** in `20261114000000`–`20261210000000`.
- **`DROP POLICY IF EXISTS` (intentional hardening / idempotency):**
  - `20261114000000` (lines 60–72): Drops `anon_read_leaderboard`, `anon_upsert_leaderboard`, `anon_update_leaderboard`, `anon_delete_leaderboard`, `auth_insert_leaderboard`, `auth_update_leaderboard`, and recreates `auth_read_leaderboard` & `auth_delete_leaderboard`.
  - `20261114020000` (lines 43, 56–60, 73–77): Drops `insert_own_state`, `update_own_state`, `delete_own_state` on `user_state` and `insert_own_workouts`, `update_own_workouts`, `delete_own_workouts` on `workout_sessions` (moving mutations exclusively into `dispatch_stryven_action` / `save_user_preferences`).
  - `20261119010000` (lines 28–30): Re-drops `insert_own_workouts`, `update_own_workouts`, `delete_own_workouts` on `workout_sessions`.
  - `20261206000000`, `20261208000000`, `20261210000000`: Standard idempotent `DROP POLICY IF EXISTS` immediately followed by `CREATE POLICY` on `study_subjects`, `study_sessions`, `study_goals`, `study_tasks`, `study_revisions`, and `workout_plans`.
- **`DROP TRIGGER IF EXISTS` (idempotent trigger replacement):**
  - `20261114010000` (line 329): `trg_enforce_user_state_progression` on `user_state`; (line 429): `trg_enforce_leaderboard_integrity` on `leaderboard`.
  - `20261209000000` (line 1240): `trg_<tbl>_touch_updated_at` across `workout_plans`, `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`.
  - `20261210000000` (line 59): `trg_workout_plans_touch_updated_at` on `workout_plans`.

### 3.3 Statements That Overwrite Existing Records
- **ONLY ONE migration performs an `UPDATE` on existing table rows:**
  - **`20261119010000` (lines 33–42):**
    1. Lines 33–38: `UPDATE public.leaderboard SET background_type = 'default', background_value = NULL WHERE background_type IS DISTINCT FROM 'animated' OR background_value IS NULL OR background_value !~ '^[A-Za-z0-9_-]{1,64}$';` — Strips custom image/video/private storage URLs from public `leaderboard` rows while preserving all progression stats and rows.
    2. Lines 40–42: `UPDATE public.leaderboard SET avatar = '🐺' WHERE avatar ~* '/storage/v1/object/sign/backgrounds/';` — Replaces private signed storage URLs on `leaderboard.avatar` with `'🐺'`. (**Note:** Does NOT modify `user_state.state` or `profiles.avatar`.)
- **Future write-time overwrites enforced by new triggers:**
  - `enforce_user_state_progression()` (`20261114010000` / `20261119010000`): Recomputes `state.level` (`stryven_level_from_xp`), `state.bestStreak`, clamps legacy `state.dailyXp` > `10000` on next update, and sets `NEW.updated_at := now()`.
  - `enforce_leaderboard_integrity()` (`20261114010000` / `20261119010000`): Normalizes `xp`/`weekly_xp`/`total_points`/`streak`/`best_streak`/`discipline_score`/`tasks_completed`/`level`/`rank_*`/`avatar`/`background_*` and sets `NEW.updated_at := now()`.
  - `stryven_touch_updated_at()` (`20261209000000` / `20261210000000`): Overwrites `NEW.updated_at := now()` on every `UPDATE` to `workout_plans`, `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`.
  - `save_user_preferences` (`20261210000000`): Mirrors cosmetic changes (`avatar`, `avatarColor`, `bannerColor`, `nameColor`, `theme`) into `public.profiles` (and auto-inserts a missing `profiles` row safely if `NOT FOUND`).

### 3.4 Ownership, Role, and Function Execution Context
- **All DDL and `CREATE OR REPLACE FUNCTION` statements MUST run as `postgres`.**
- Every `SECURITY DEFINER` function (`handle_new_user`, `enforce_user_state_progression`, `enforce_leaderboard_integrity`, `sync_my_leaderboard_entry`, `save_user_preferences`, `dispatch_stryven_action`) sets `SET search_path = ''` and qualifies all objects with `public.` / `pg_catalog.` / `auth.`.
- In `20261119010000` lines 441–448, `ALTER FUNCTION` updates `search_path` without altering function ownership. Post-migration checks verify `proowner` is `postgres` across all `public` progression functions.

### 3.5 RLS and Privilege Grant Changes
| Object | Before Recovery (Live Probe / Baseline) | After Recovery (`20261114000000`–`20261210000000`) |
|---|---|---|
| `public.leaderboard` | `anon` holds `SELECT` (`200 []`) | `REVOKE ALL FROM PUBLIC, anon`; `authenticated` gets `SELECT, DELETE` only (`INSERT/UPDATE` via `sync_my_leaderboard_entry` RPC). |
| `public.user_state` | `anon` holds `SELECT` (`200 []`); `authenticated` had CRUD | `REVOKE ALL FROM PUBLIC, anon`; `authenticated` gets `SELECT` only (all writes via `dispatch_stryven_action` & `save_user_preferences`). |
| `public.workout_sessions` | `anon` holds `SELECT` (`200 []`); `authenticated` had CRUD | `REVOKE ALL FROM PUBLIC, anon`; `authenticated` gets `SELECT` only (writes via `dispatch_stryven_action`). |
| `public.progression_events` | Missing (`404 PGRST205`) | RLS enabled; `REVOKE ALL FROM PUBLIC, anon`; `authenticated` gets `SELECT` own rows only. |
| `public.study_sessions` | Missing (`404 PGRST205`) | RLS enabled; `REVOKE ALL FROM PUBLIC, anon`; `authenticated` gets `SELECT` own rows only (writes via `dispatch_stryven_action`). |
| `public.study_subjects`, `study_tasks`, `study_revisions`, `study_goals` | Missing (`404 PGRST205`) | RLS enabled; `REVOKE ALL FROM PUBLIC, anon`; `authenticated` gets owner-scoped `SELECT, INSERT, UPDATE, DELETE`. |
| `public.workout_plans` | Exists; `anon` denied (`401 42501`); policies unknown | Owner-scoped `SELECT, INSERT, UPDATE, DELETE` (`auth.uid() = user_id`); `REVOKE ALL FROM PUBLIC, anon`. (**Check for extra legacy policies in Step 0!**) |
| Legacy `save_shadow_army_state(jsonb,jsonb,int)` | Unknown remotely | Revoked from `PUBLIC, anon, authenticated` (`20261119010000` lines 45–50). |
| `stryven_*`, `handle_new_user`, triggers | Missing | `REVOKE ALL FROM PUBLIC, anon, authenticated`. |
| Client RPCs (`dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`) | Missing (`PGRST202`) | `REVOKE ALL FROM PUBLIC, anon`; `GRANT EXECUTE TO authenticated`. |

### 3.6 Conflicting or Edge-Case Constraint Audit
1. **`leaderboard` CHECK constraints (`20261114000000`) & `workout_sessions`/`user_state` CHECKs (`20261114010000`):** All 6 use `NOT VALID` + `IF NOT EXISTS` + `conrelid`, so pre-existing rows will NOT cause migration failure during `ALTER TABLE`. However, if an existing `user_state` row has `state IS NULL` or `jsonb_typeof(state) <> 'object'`, `trg_enforce_user_state_progression` will reject future updates until normalized; Step 0 checks for any bad rows first.
2. **`study_subjects_priority_check` (`20261208000000` line 24):** Checks `WHERE conname = 'study_subjects_priority_check'` without `conrelid` — safe because `study_subjects` is newly created in Step 7 and the constraint name is unique in `public`.
3. **`workout_plans` PK/UNIQUE constraint (`20261210000000` line 13):** **Potential silent failure point** — analyzed in full in Section 4.
4. **Legacy `profiles` duplicates:** `save_user_preferences` rejects username updates if another user holds `lower(username)`, and `profiles_username_unique_key` rejects exact duplicates. Step 0 checks for existing `profiles` collisions or `auth.users` missing `profiles` rows.

---

## 4. Deep Investigation: Existing Remote `workout_plans` & Preservation Strategy

### 4.1 Verified Remote State vs. Client & Migration Expectations
- **Live Remote Probe Facts (`docs/STRYVEN_REMOTE_DATABASE_FORENSIC_REPORT.md` Section 3 & 5):**
  - `workout_plans?select=user_id,days,updated_at&limit=0` -> **`HTTP 401` (`42501 permission denied for table workout_plans`)**: confirms table **EXISTS** remotely with `user_id`, `days`, `updated_at` and `anon` privileges revoked.
  - `workout_plans?select=id&limit=0` -> **`HTTP 400` (`42703 column workout_plans.id does not exist`)**: confirms no `id` column.
  - `workout_plans?select=user_id,days,created_at,updated_at&limit=0` -> **`HTTP 400` (`42703 column workout_plans.created_at does not exist`)**: confirms `created_at` is missing.
- **Active Frontend Usage (`src/hooks/useWorkoutSplit.ts` lines 260–262, 306–316, 324–328; `src/store/useStore.ts` lines 2376–2383):**
  - Reads: `.from('workout_plans').select('days, updated_at').eq('user_id', targetUserId).maybeSingle()`
  - Writes: `.from('workout_plans').upsert({ user_id: targetUserId, days: cloudDays, updated_at: updatedIso }, { onConflict: 'user_id' })`

### 4.2 Why `CREATE TABLE IF NOT EXISTS` in `20261210000000` Is a Silent No-Op Remotely
Because `public.workout_plans` already exists on `qpjnxqrkyrfhxvadvhmv`, PostgreSQL **completely skips** lines 12–17 of `20261210000000`:
```sql
CREATE TABLE IF NOT EXISTS public.workout_plans (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  days jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```
This creates **four specific risks** that MUST be checked in Step 0 and resolved non-destructively before Step 10 (`20261210000000`):
1. **Missing `PRIMARY KEY` or `UNIQUE` constraint/index on `user_id`:** If the out-of-band remote table was created without a `PRIMARY KEY` or `UNIQUE` index on `user_id`, `CREATE TABLE IF NOT EXISTS` will NOT add one. Every `.upsert(..., { onConflict: 'user_id' })` call from `useWorkoutSplit.ts` and `useStore.ts` would then fail at runtime with PostgreSQL `42P10: there is no unique or exclusion constraint matching the ON CONFLICT specification`.
2. **Possible duplicate `user_id` rows:** If no PK/unique constraint existed previously, a user could theoretically have >1 row in `workout_plans`. Blindly running `ALTER TABLE ... ADD PRIMARY KEY` would fail with `23505`, and `DELETE` without backup would lose data.
3. **Drifted column types or missing `DEFAULT auth.uid()`:** `ADD COLUMN IF NOT EXISTS days jsonb ...` is also skipped because `days` and `updated_at` already exist. If `days` were `json` or `text` instead of `jsonb`, or `user_id` lacked `DEFAULT auth.uid()`, behavior could diverge silently.
4. **Surviving legacy RLS policies:** `20261210000000` lines 26–40 only drop the 4 named policies (`select_own_workout_plans`, `insert_own_workout_plans`, `update_own_workout_plans`, `delete_own_workout_plans`). If the remote `workout_plans` table has an older differently-named permissive policy (e.g., `"Users manage own workout_plans"` or an unrestricted `USING (true)` policy), PostgreSQL combines permissive policies with `OR`, leaving the legacy policy active!

### 4.3 Non-Destructive `workout_plans` Preservation & Remediation Procedure
1. **Never drop `public.workout_plans`.**
2. **Archive first (Step 0/1):** Snapshot every existing `workout_plans` row into a private admin recovery table (`private_recovery_backup.workout_plans_20261211`) alongside `pg_dump`.
3. **Conditionally remediate only what Step 0 proves is missing (Pre-Migration Fix Script — Section 5.3):**
   - If Step 0 shows duplicate `user_id` rows (>0), archive discarded older rows into `private_recovery_backup.workout_plans_dups_20261211`, keeping the single canonical row per `user_id` ordered by `updated_at DESC NULLS LAST, (CASE WHEN jsonb_typeof(days::jsonb) = 'array' THEN jsonb_array_length(days::jsonb) ELSE 0 END) DESC, ctid DESC`.
   - If Step 0 shows **no** non-partial `PRIMARY KEY` or `UNIQUE` constraint/index on `(user_id)`, add `ALTER TABLE public.workout_plans ADD CONSTRAINT workout_plans_pkey PRIMARY KEY (user_id);` (or `CREATE UNIQUE INDEX IF NOT EXISTS workout_plans_user_id_uniq ON public.workout_plans (user_id);` if another PK exists).
   - If Step 0 shows `user_id` lacks `DEFAULT auth.uid()`, run `ALTER TABLE public.workout_plans ALTER COLUMN user_id SET DEFAULT auth.uid();`.
   - If Step 0 shows legacy RLS policies on `public.workout_plans` with names outside the 4 canonical policies, drop those exact legacy policy names explicitly.
4. **Effect of Steps 8, 9, and 10 on preserved rows:**
   - `20261208000000`: `ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()` -> no-op (existing `updated_at` timestamps untouched).
   - `20261209000000`: Attaches `trg_workout_plans_touch_updated_at` (`BEFORE UPDATE`) -> untouched until a future update.
   - `20261210000000`: `ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now()` -> backfills `created_at` with `now()` while **100% preserving every existing `user_id`, `days`, and `updated_at` value**.

---

## 5. Pre-Migration Backup, Pre-Flight Verification & Conditional Guard Pack

### 5.1 Mandatory Backups (Before Running Any SQL)
1. **Platform Backup / PITR:** Verify a fresh Supabase Dashboard Backup or Point-in-Time Recovery timestamp in **Project Settings -> Database -> Backups** for `qpjnxqrkyrfhxvadvhmv`.
2. **Full Logical Snapshot (`pg_dump`):**
   ```bash
   pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" -f stryven_pre_recovery_backup.dump
   pg_dump --schema=public --data-only --inserts --no-owner "$DATABASE_URL" -f stryven_public_data_backup.sql
   ```
3. **In-Database Private Recovery Snapshot Schema (Optional Secondary Safety Net before Step 1):**
   *(Revoked from `PUBLIC`, `anon`, and `authenticated` — visible only to `postgres` / `service_role`; drop manually only after recovery passes all QA.)*
   ```sql
   CREATE SCHEMA IF NOT EXISTS private_recovery_backup;
   REVOKE ALL ON SCHEMA private_recovery_backup FROM PUBLIC, anon, authenticated;

   CREATE TABLE IF NOT EXISTS private_recovery_backup.profiles_20261211 AS TABLE public.profiles;
   CREATE TABLE IF NOT EXISTS private_recovery_backup.user_state_20261211 AS TABLE public.user_state;
   CREATE TABLE IF NOT EXISTS private_recovery_backup.leaderboard_20261211 AS TABLE public.leaderboard;
   CREATE TABLE IF NOT EXISTS private_recovery_backup.workout_sessions_20261211 AS TABLE public.workout_sessions;
   CREATE TABLE IF NOT EXISTS private_recovery_backup.workout_plans_20261211 AS TABLE public.workout_plans;
   ```

### 5.2 Read-Only Pre-Flight Verification Queries (Run in Supabase SQL Editor First)
Run every query below **before** Step 1 and record the outputs:

```sql
-- PF-1. Remote migration history
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- PF-2. Existing public tables, RLS status, and exact live row counts
SELECT 'profiles' AS tbl, count(*) AS rows FROM public.profiles
UNION ALL SELECT 'user_state', count(*) FROM public.user_state
UNION ALL SELECT 'leaderboard', count(*) FROM public.leaderboard
UNION ALL SELECT 'workout_sessions', count(*) FROM public.workout_sessions
UNION ALL SELECT 'workout_plans', count(*) FROM public.workout_plans
UNION ALL SELECT 'shadow_army_state', count(*) FROM public.shadow_army_state;

SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

-- PF-3. Exact column definitions for workout_plans, profiles, user_state, workout_sessions, leaderboard
SELECT table_name, ordinal_position, column_name, data_type, udt_name, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('workout_plans', 'profiles', 'user_state', 'workout_sessions', 'leaderboard')
ORDER BY table_name, ordinal_position;

-- PF-4. Constraints & indexes (MUST confirm workout_plans PK/Unique on user_id & profiles_username_unique_key)
SELECT conrelid::regclass AS table_name, conname, contype, pg_get_constraintdef(oid) AS def
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
ORDER BY table_name::text, conname;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- PF-5. Existing RLS policies on public & storage.objects (MUST check for legacy workout_plans/user_state/leaderboard policies)
SELECT schemaname, tablename, policyname, permissive, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

-- PF-6. Auth trigger & existing public functions
SELECT event_object_schema, event_object_table, trigger_name, action_timing, event_manipulation, action_statement
FROM information_schema.triggers
WHERE event_object_schema IN ('public', 'auth')
ORDER BY event_object_schema, event_object_table, trigger_name;

SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
       pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS security_definer, p.proconfig AS config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname, args;

-- PF-7. Pre-flight data & constraint integrity checks
SELECT 'workout_plans_dup_users' AS check_name, count(*) AS issue_count
FROM (SELECT user_id FROM public.workout_plans GROUP BY user_id HAVING count(*) > 1) d
UNION ALL
SELECT 'workout_plans_null_user_id', count(*) FROM public.workout_plans WHERE user_id IS NULL
UNION ALL
SELECT 'profiles_dup_exact_username', count(*)
FROM (SELECT username FROM public.profiles GROUP BY 1 HAVING count(*) > 1) p1
UNION ALL
SELECT 'profiles_dup_lower_username', count(*)
FROM (SELECT lower(username) FROM public.profiles GROUP BY 1 HAVING count(*) > 1) p2
UNION ALL
SELECT 'users_missing_profile', count(*)
FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE p.id IS NULL
UNION ALL
SELECT 'user_state_non_object_json', count(*)
FROM public.user_state WHERE state IS NULL OR jsonb_typeof(state) <> 'object'
UNION ALL
SELECT 'workout_sessions_bad_duration', count(*)
FROM public.workout_sessions WHERE duration_seconds < 0 OR duration_seconds > 86400
UNION ALL
SELECT 'leaderboard_rows_to_scrub_bg', count(*)
FROM public.leaderboard
WHERE background_type IS DISTINCT FROM 'animated'
   OR background_value IS NULL
   OR background_value !~ '^[A-Za-z0-9_-]{1,64}$'
UNION ALL
SELECT 'leaderboard_rows_to_scrub_avatar', count(*)
FROM public.leaderboard
WHERE avatar ~* '/storage/v1/object/sign/backgrounds/';

-- PF-8. Preview exact leaderboard rows that Step 5 (20261119010000) will scrub (0 rows destroyed)
SELECT user_id, username, avatar, background_type, background_value
FROM public.leaderboard
WHERE background_type IS DISTINCT FROM 'animated'
   OR background_value IS NULL
   OR background_value !~ '^[A-Za-z0-9_-]{1,64}$'
   OR avatar ~* '/storage/v1/object/sign/backgrounds/';
```

### 5.3 Conditional Pre-Migration Guards (Run ONLY If Needed Based on Pre-Flight Results)
1. **If `PF-4` shows NO `PRIMARY KEY` or non-partial `UNIQUE` index on `public.workout_plans(user_id)`:**
   ```sql
   -- Only if PF-7 workout_plans_dup_users > 0: archive duplicates, keep newest row per user_id
   CREATE TABLE IF NOT EXISTS private_recovery_backup.workout_plans_dups_20261211 AS
   WITH ranked AS (
     SELECT ctid AS row_ctid, *,
            row_number() OVER (
              PARTITION BY user_id
              ORDER BY updated_at DESC NULLS LAST, ctid DESC
            ) AS rn
     FROM public.workout_plans
   )
   SELECT * FROM ranked WHERE rn > 1;

   DELETE FROM public.workout_plans wp
   USING private_recovery_backup.workout_plans_dups_20261211 d
   WHERE wp.ctid = d.row_ctid;

   -- Ensure user_id default & non-partial unique/PK target for ON CONFLICT (user_id)
   ALTER TABLE public.workout_plans ALTER COLUMN user_id SET DEFAULT auth.uid();

   DO $$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'public.workout_plans'::regclass AND contype IN ('p', 'u')
     ) THEN
       ALTER TABLE public.workout_plans ADD CONSTRAINT workout_plans_pkey PRIMARY KEY (user_id);
     END IF;
   END $$;
   ```
2. **If `PF-4` shows `profiles_username_unique_key` is missing on `public.profiles` (and `PF-7` `profiles_dup_exact_username = 0`):**
   ```sql
   ALTER TABLE public.profiles ADD CONSTRAINT profiles_username_unique_key UNIQUE (username);
   ```
3. **If `PF-5` shows any legacy policies on `public.workout_plans` with names NOT in `('select_own_workout_plans','insert_own_workout_plans','update_own_workout_plans','delete_own_workout_plans')`:**
   Drop each legacy policy by exact name (`DROP POLICY "<legacy_name>" ON public.workout_plans;`).

---

## 6. Chronological Migration Recovery Package (Steps 1–10)

Each step below maps 1-to-1 to the exact local migration file in `supabase/migrations/`, separates **Schema Changes**, **Security Changes**, and **Data Transformations**, and provides **Post-Migration Verification Queries**.

> **Note on Long PL/pgSQL Function Bodies:** For the 4 multi-thousand-line files (`20261114020000`, `20261119010000`, `20261206000000`, `20261209000000`), all DDL, constraints, indexes, RLS/policies/grants, trigger attachments, data transformations, and compact helper functions are provided verbatim in their separated blocks, while the large `SECURITY DEFINER` PL/pgSQL function bodies (`dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`, `enforce_user_state_progression`, `enforce_leaderboard_integrity`, `stryven_build_default_state`, `stryven_perform_daily_rollover`, `stryven_apply_reward_and_streak`) cite the exact verified line ranges in `supabase/migrations/<filename>.sql` so zero typos can occur during copy/paste.

---

### Step 1 — `20261114000000_leaderboard_weekly_and_streak_integrity.sql`
- **Risk Classification:** **High Security Impact / Low Schema Risk**
- **Dependencies:** `public.leaderboard` baseline (`20260801094509`).
- **Behavioral Impact:** Immediately blocks `anon` from reading `public.leaderboard` and revokes direct client `INSERT`/`UPDATE` on `leaderboard` until Step 2 installs `sync_my_leaderboard_entry`. (Run Step 1 and Step 2 back-to-back in the same maintenance window.)

#### 1A. Schema Changes
```sql
ALTER TABLE public.leaderboard
  ADD COLUMN IF NOT EXISTS weekly_xp bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS week_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS best_streak int NOT NULL DEFAULT 0;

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
```

#### 1B. Security Changes (RLS, Grants, Policies)
```sql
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
```

#### 1C. Data Transformations
- **None** (`ADD COLUMN ... DEFAULT` populates new columns non-destructively).

#### 1D. Post-Migration Verification Queries (Step 1)
```sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'leaderboard'
  AND column_name IN ('weekly_xp', 'week_key', 'best_streak');

SELECT conname, convalidated, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.leaderboard'::regclass
  AND conname IN ('leaderboard_xp_non_negative','leaderboard_weekly_xp_non_negative','leaderboard_streak_non_negative','leaderboard_level_positive');

SELECT grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privs
FROM information_schema.table_privileges
WHERE table_schema = 'public' AND table_name = 'leaderboard' AND grantee IN ('PUBLIC','anon','authenticated')
GROUP BY grantee;

SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname = 'public' AND tablename = 'leaderboard';

SELECT count(*) AS leaderboard_row_count FROM public.leaderboard;
```

---

### Step 2 — `20261114010000_leaderboard_and_state_integrity_hardening.sql`
- **Risk Classification:** **Medium Risk**
- **Dependencies:** Step 1 (`20261114000000`).
- **Source File:** `supabase/migrations/20261114010000_leaderboard_and_state_integrity_hardening.sql` (743 lines).

#### 2A. Schema Changes (Pure Helpers & `NOT VALID` Table Constraints)
Execute lines **13–34**, **38–46**, **50–65**, **69–90**, **94–108**, and **716–742** of `supabase/migrations/20261114010000_leaderboard_and_state_integrity_hardening.sql`:
- Pure helper functions:
  - `public.stryven_level_from_xp(bigint)` (lines 14–34)
  - `public.stryven_iso_week_key(date)` (lines 39–46)
  - `public.stryven_try_parse_date(text)` (lines 51–65)
  - `public.stryven_try_parse_bigint(text, bigint)` (lines 70–90)
  - `public.stryven_try_parse_int(text, int)` (lines 94–108)
- Additive `NOT VALID` integrity constraints:
```sql
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'workout_sessions_duration_bounds'
      AND conrelid = 'public.workout_sessions'::regclass
  ) THEN
    ALTER TABLE public.workout_sessions
      ADD CONSTRAINT workout_sessions_duration_bounds
      CHECK (duration_seconds >= 0 AND duration_seconds <= 86400) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_state_is_json_object'
      AND conrelid = 'public.user_state'::regclass
  ) THEN
    ALTER TABLE public.user_state
      ADD CONSTRAINT user_state_is_json_object
      CHECK (jsonb_typeof(state) = 'object') NOT VALID;
  END IF;
END $$;
```

#### 2B. Security Changes (`SECURITY DEFINER` Triggers, Client RPCs & Helper Revokes)
Execute lines **36, 48, 67, 92, 110**, **113–335** (`enforce_user_state_progression` + `trg_enforce_user_state_progression`), **338–435** (`enforce_leaderboard_integrity` + `trg_enforce_leaderboard_integrity`), **439–693** (`sync_my_leaderboard_entry(text)` + grants), and **696–714** (`hide_my_leaderboard_entry()` + grants) of `20261114010000`:
```sql
-- Lock down internal helper functions from client execution
REVOKE ALL ON FUNCTION public.stryven_level_from_xp(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_iso_week_key(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_date(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_bigint(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_try_parse_int(text, int) FROM PUBLIC, anon, authenticated;
-- Plus SECURITY DEFINER trigger functions & triggers (lines 113-435),
-- sync_my_leaderboard_entry(text) (lines 439-693), and hide_my_leaderboard_entry() (lines 696-714).
```

#### 2C. Data Transformations
- **None** at migration time. *(Runtime note: `sync_my_leaderboard_entry` / `hide_my_leaderboard_entry` delete a caller's own `leaderboard` row when `showOnLeaderboard = false`.)*

#### 2D. Post-Migration Verification Queries (Step 2)
```sql
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'stryven_level_from_xp','stryven_iso_week_key','stryven_try_parse_date',
    'stryven_try_parse_bigint','stryven_try_parse_int',
    'enforce_user_state_progression','enforce_leaderboard_integrity',
    'sync_my_leaderboard_entry','hide_my_leaderboard_entry'
  )
ORDER BY p.proname;

SELECT event_object_table, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND trigger_name IN ('trg_enforce_user_state_progression', 'trg_enforce_leaderboard_integrity');

SELECT conrelid::regclass, conname, convalidated
FROM pg_constraint
WHERE conname IN ('workout_sessions_duration_bounds', 'user_state_is_json_object');
```

---

### Step 3 — `20261114020000_server_authoritative_user_state_anticheat.sql`
- **Risk Classification:** **CRITICAL Security / Client Write-Lock Breakpoint**
- **Dependencies:** Step 2 (`20261114010000`).
- **Source File:** `supabase/migrations/20261114020000_server_authoritative_user_state_anticheat.sql` (1,722 lines).
- **Important Note:** Revokes all direct client writes on `user_state` and `workout_sessions` (and `anon` `SELECT` grants) while exposing `save_user_preferences` and `dispatch_stryven_action`. Note that live remote `workout_sessions` already has the 4 metadata columns (`ADD COLUMN IF NOT EXISTS` safely preserves them).

#### 3A. Schema Changes (`progression_events`, `workout_sessions` & `user_state` Columns, Internal Helpers)
```sql
CREATE TABLE IF NOT EXISTS public.progression_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  idempotency_key text NOT NULL,
  xp_awarded bigint NOT NULL DEFAULT 0,
  points_awarded bigint NOT NULL DEFAULT 0,
  coins_delta bigint NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT progression_events_user_action_key_uniq UNIQUE (user_id, action_type, idempotency_key)
);

CREATE INDEX IF NOT EXISTS progression_events_user_created_idx
  ON public.progression_events (user_id, created_at DESC);

ALTER TABLE public.workout_sessions
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS ended_at timestamptz,
  ADD COLUMN IF NOT EXISTS exercises_completed int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.user_state
  ADD COLUMN IF NOT EXISTS progression_epoch int NOT NULL DEFAULT 0;
```
Plus internal progression helpers from `supabase/migrations/20261114020000_server_authoritative_user_state_anticheat.sql`:
- `stryven_build_default_state(date, text)` (lines 94–223)
- `stryven_canonical_core_task_points(text)` (lines 228–244)
- `stryven_resolve_today(text)` (lines 249–263)
- `stryven_count_total_quests(jsonb, text)` (lines 268–305)
- `stryven_perform_daily_rollover(jsonb, date)` (lines 310–383)
- `stryven_apply_reward_and_streak(...)` (lines 388–555)

#### 3B. Security Changes (RLS, Direct-Write Revokes, RPCs & Helper Locks)
```sql
-- 1. progression_events RLS & SELECT-only grant
ALTER TABLE public.progression_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.progression_events FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.progression_events FROM authenticated;
GRANT SELECT ON TABLE public.progression_events TO authenticated;

DROP POLICY IF EXISTS "select_own_progression_events" ON public.progression_events;
CREATE POLICY "select_own_progression_events"
ON public.progression_events FOR SELECT
TO authenticated
USING ((select auth.uid()) = user_id);

-- 2. Lock down user_state direct writes (SELECT own row only)
ALTER TABLE public.user_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_state FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_state FROM authenticated;
GRANT SELECT ON TABLE public.user_state TO authenticated;

DROP POLICY IF EXISTS "insert_own_state" ON public.user_state;
DROP POLICY IF EXISTS "update_own_state" ON public.user_state;
DROP POLICY IF EXISTS "delete_own_state" ON public.user_state;

DROP POLICY IF EXISTS "select_own_state" ON public.user_state;
CREATE POLICY "select_own_state"
ON public.user_state FOR SELECT
TO authenticated
USING ((select auth.uid()) = user_id);

-- 3. Lock down workout_sessions direct writes (SELECT own rows only)
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workout_sessions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.workout_sessions FROM authenticated;
GRANT SELECT ON TABLE public.workout_sessions TO authenticated;

DROP POLICY IF EXISTS "insert_own_workouts" ON public.workout_sessions;
DROP POLICY IF EXISTS "update_own_workouts" ON public.workout_sessions;
DROP POLICY IF EXISTS "delete_own_workouts" ON public.workout_sessions;

DROP POLICY IF EXISTS "select_own_workouts" ON public.workout_sessions;
CREATE POLICY "select_own_workouts"
ON public.workout_sessions FOR SELECT
TO authenticated
USING ((select auth.uid()) = user_id);
```
Then execute the Security RPCs & helper `REVOKE`s from `20261114020000`:
- Helper `REVOKE ALL ... FROM PUBLIC, anon, authenticated` (lines 225, 246, 265, 307, 385, 557)
- `public.save_user_preferences(jsonb, text)` + grants (lines 560–902)
- `public.dispatch_stryven_action(text, jsonb, text)` + grants (lines 905–1721)

#### 3C. Data Transformations
- **None** at migration time. *(Runtime note: `dispatch_stryven_action('reset_my_progression')` deletes only the authenticated caller's `workout_sessions` rows and increments `progression_epoch`.)*

#### 3D. Post-Migration Verification Queries (Step 3)
```sql
SELECT count(*) AS user_state_rows FROM public.user_state;
SELECT count(*) AS workout_sessions_rows FROM public.workout_sessions;
SELECT count(*) AS progression_events_rows FROM public.progression_events;

SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privs
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN ('progression_events', 'user_state', 'workout_sessions')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;

SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('progression_events', 'user_state', 'workout_sessions')
ORDER BY tablename, policyname;

SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('save_user_preferences', 'dispatch_stryven_action');
```

---

### Step 4 — `20261119000000_handle_new_user_username_conflict_and_guards.sql`
- **Risk Classification:** **Low Risk**
- **Dependencies:** `public.profiles` + `profiles_username_unique_key` (`20260801094541`); `on_auth_user_created` trigger on `auth.users` (`20260804225441`).

#### 4A. Schema Changes
- **None.**

#### 4B. Security Changes (`SECURITY DEFINER` Signup Trigger Function)
```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_name text;
  v_base text;
  v_candidate text;
  v_suffix text;
  v_attempt int;
BEGIN
  v_raw_name := pg_catalog.btrim(pg_catalog.regexp_replace(
    COALESCE(NEW.raw_user_meta_data->>'username', NEW.raw_user_meta_data->>'name', ''),
    '\s+',
    ' ',
    'g'
  ));
  IF v_raw_name IS NULL OR v_raw_name = '' OR pg_catalog.char_length(v_raw_name) < 3 THEN
    v_raw_name := 'Hunter';
  END IF;
  v_base := pg_catalog.left(v_raw_name, 20);

  FOR v_attempt IN 0..8 LOOP
    IF v_attempt = 0 THEN
      v_candidate := v_base;
    ELSIF v_attempt = 1 THEN
      v_suffix := '-' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 6);
      v_candidate := pg_catalog.left(v_base, 20 - pg_catalog.length(v_suffix)) || v_suffix;
    ELSE
      v_suffix := '-' || v_attempt::text || pg_catalog.substr(pg_catalog.md5(NEW.id::text || ':' || v_attempt::text), 1, 5);
      v_candidate := pg_catalog.left(v_base, 20 - pg_catalog.length(v_suffix)) || v_suffix;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.profiles AS p
      WHERE pg_catalog.lower(p.username) = pg_catalog.lower(v_candidate)
    ) THEN
      CONTINUE;
    END IF;

    BEGIN
      INSERT INTO public.profiles (id, username)
      VALUES (NEW.id, v_candidate)
      ON CONFLICT (id) DO NOTHING;
      RETURN NEW;
    EXCEPTION
      WHEN unique_violation THEN
        CONTINUE;
    END;
  END LOOP;

  v_candidate := 'H-' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 18);
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, v_candidate)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Conditional guard ONLY if PF-6 showed on_auth_user_created missing on auth.users:
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'auth' AND c.relname = 'users' AND t.tgname = 'on_auth_user_created'
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END $$;
```

#### 4C. Data Transformations
- **None.**

#### 4D. Post-Migration Verification Queries (Step 4)
```sql
SELECT p.proname, p.prosecdef, p.proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'handle_new_user';

SELECT trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE event_object_schema = 'auth' AND event_object_table = 'users' AND trigger_name = 'on_auth_user_created';
```

---

### Step 5 — `20261119010000_security_blocker_remediation.sql`
- **Risk Classification:** **Medium-High Risk** (contains the **only migration-time `UPDATE`** across all 10 files + 8 `ALTER FUNCTION` dependencies)
- **Dependencies:** Steps 1, 2, 3, and 4 (`20261114000000`–`20261119000000`).
- **Source File:** `supabase/migrations/20261119010000_security_blocker_remediation.sql` (2,108 lines).

#### 5A. Schema Changes
```sql
ALTER TABLE public.user_state
  ADD COLUMN IF NOT EXISTS progression_epoch int NOT NULL DEFAULT 0;
```
And re-asserts `public.stryven_canonical_core_task_points(text)` (lines 53–69), `stryven_perform_daily_rollover(jsonb, date)` (lines 697–770), and `stryven_apply_reward_and_streak(...)` (lines 772–935).

#### 5B. Security Changes (RLS/Privilege Convergence, `search_path` Pinning & Converged RPCs)
```sql
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workout_sessions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.workout_sessions FROM authenticated;
GRANT SELECT ON TABLE public.workout_sessions TO authenticated;

DROP POLICY IF EXISTS "insert_own_workouts" ON public.workout_sessions;
DROP POLICY IF EXISTS "update_own_workouts" ON public.workout_sessions;
DROP POLICY IF EXISTS "delete_own_workouts" ON public.workout_sessions;

-- Conditionally revoke legacy public.save_shadow_army_state if present
DO $$
BEGIN
  IF to_regprocedure('public.save_shadow_army_state(jsonb,jsonb,integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.save_shadow_army_state(jsonb, jsonb, integer) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- Pin search_path = '' on all 8 helpers created in Steps 2 & 3
ALTER FUNCTION public.stryven_level_from_xp(bigint) SET search_path = '';
ALTER FUNCTION public.stryven_iso_week_key(date) SET search_path = '';
ALTER FUNCTION public.stryven_try_parse_date(text) SET search_path = '';
ALTER FUNCTION public.stryven_try_parse_bigint(text, bigint) SET search_path = '';
ALTER FUNCTION public.stryven_try_parse_int(text, int) SET search_path = '';
ALTER FUNCTION public.stryven_build_default_state(date, text) SET search_path = '';
ALTER FUNCTION public.stryven_resolve_today(text) SET search_path = '';
ALTER FUNCTION public.stryven_count_total_quests(jsonb, text) SET search_path = '';
```
Also execute the converged function definitions & ACL blocks from `supabase/migrations/20261119010000_security_blocker_remediation.sql`:
- `handle_new_user()` (lines 74–137)
- `enforce_user_state_progression()` (lines 140–348)
- `enforce_leaderboard_integrity()` (lines 350–438)
- `sync_my_leaderboard_entry(text)` (lines 451–694)
- `save_user_preferences(jsonb, text)` (lines 938–1275)
- `dispatch_stryven_action(text, jsonb, text)` (lines 1278–2082)
- Final `REVOKE`/`GRANT` convergence block (lines 2085–2107)

#### 5C. Data Transformations (**ONLY Migration-Time `UPDATE` Across All 10 Migrations**)
> Pre-review the exact affected rows first using `PF-8` from Section 5.2. Zero rows are deleted; only invalid public leaderboard media URLs are sanitized.

```sql
UPDATE public.leaderboard
SET background_type = 'default',
    background_value = NULL
WHERE background_type IS DISTINCT FROM 'animated'
   OR background_value IS NULL
   OR background_value !~ '^[A-Za-z0-9_-]{1,64}$';

UPDATE public.leaderboard
SET avatar = '🐺'
WHERE avatar ~* '/storage/v1/object/sign/backgrounds/';
```

#### 5D. Post-Migration Verification Queries (Step 5)
```sql
SELECT count(*) AS leaderboard_rows FROM public.leaderboard;

SELECT count(*) AS remaining_unsafe_lb_rows
FROM public.leaderboard
WHERE (background_type = 'default' AND background_value IS NOT NULL)
   OR (background_type = 'animated' AND (background_value IS NULL OR background_value !~ '^[A-Za-z0-9_-]{1,64}$'))
   OR avatar ~* '/storage/v1/object/sign/backgrounds/';

SELECT p.proname, p.proconfig,
       pg_get_userbyid(p.proowner) AS owner,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.proname LIKE 'stryven_%' OR p.proname IN (
    'handle_new_user','enforce_user_state_progression','enforce_leaderboard_integrity',
    'sync_my_leaderboard_entry','hide_my_leaderboard_entry',
    'save_user_preferences','dispatch_stryven_action','save_shadow_army_state'
  ))
ORDER BY p.proname;
```

---

### Step 6 — `20261203000000_fix_streak_shield_rollover.sql`
- **Risk Classification:** **Low Risk**
- **Dependencies:** Step 5 (`20261119010000`).

#### 6A. Schema Changes (`stryven_perform_daily_rollover` Update)
Execute lines **13–92** of `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql` (updates `v_last_active_str := to_char(p_today - 1, 'YYYY-MM-DD')` when consuming a Streak Shield on `v_diff = 2`). *(Note: later expanded in Step 9 to also reset `dailyStudyXp` / `studyDailyXpDate`.)*

#### 6B. Security Changes
```sql
REVOKE ALL ON FUNCTION public.stryven_perform_daily_rollover(jsonb, date) FROM PUBLIC, anon, authenticated;
```

#### 6C. Data Transformations
- **None.**

#### 6D. Post-Migration Verification Queries (Step 6)
```sql
SELECT p.proname, p.proconfig,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
       position('p_today - 1' in pg_get_functiondef(p.oid)) > 0 AS has_shield_fix
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'stryven_perform_daily_rollover';
```

---

### Step 7 — `20261206000000_study_system_and_leaderboard_convergence.sql`
- **Risk Classification:** **Medium Risk**
- **Dependencies:** Step 6 (`20261203000000`) & Steps 1–5.
- **Source File:** `supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql` (1,444 lines).

#### 7A. Schema Changes (`leaderboard` Convergence + `study_subjects`, `study_sessions`, `study_goals`)
```sql
-- 1. Converge public.leaderboard columns additively
ALTER TABLE public.leaderboard
  ADD COLUMN IF NOT EXISTS weekly_xp bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS week_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS best_streak int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discipline_score int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tasks_completed int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rank_id text NOT NULL DEFAULT 'E',
  ADD COLUMN IF NOT EXISTS rank_name text NOT NULL DEFAULT 'E-Rank',
  ADD COLUMN IF NOT EXISTS rank_emoji text NOT NULL DEFAULT '◈',
  ADD COLUMN IF NOT EXISTS aura_color text NOT NULL DEFAULT '#ff7a18',
  ADD COLUMN IF NOT EXISTS background_type text NOT NULL DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS background_value text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. Study Subjects table
CREATE TABLE IF NOT EXISTS public.study_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  local_id text,
  title text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 60),
  color text NOT NULL DEFAULT '#38bdf8' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  weekly_target_minutes int NOT NULL DEFAULT 120 CHECK (weekly_target_minutes BETWEEN 0 AND 2400),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_subjects_user_local_uniq UNIQUE (user_id, local_id)
);

CREATE INDEX IF NOT EXISTS idx_study_subjects_user ON public.study_subjects(user_id, created_at);

-- 3. Study Sessions table (server-authoritative inserts via dispatch_stryven_action)
CREATE TABLE IF NOT EXISTS public.study_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.study_subjects(id) ON DELETE SET NULL,
  local_id text NOT NULL,
  subject_title text NOT NULL DEFAULT 'Unassigned Focus',
  subject_color text NOT NULL DEFAULT '#38bdf8' CHECK (subject_color ~ '^#[0-9A-Fa-f]{6}$'),
  duration_seconds int NOT NULL CHECK (duration_seconds BETWEEN 1 AND 28800),
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  date_key text NOT NULL CHECK (date_key ~ '^\d{4}-\d{2}-\d{2}$'),
  xp_awarded int NOT NULL DEFAULT 0 CHECK (xp_awarded BETWEEN 0 AND 180),
  notes text NOT NULL DEFAULT '' CHECK (pg_catalog.char_length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_sessions_user_local_uniq UNIQUE (user_id, local_id)
);

CREATE INDEX IF NOT EXISTS idx_study_sessions_user_ended ON public.study_sessions(user_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_date ON public.study_sessions(user_id, date_key);

-- 4. Study Goals table
CREATE TABLE IF NOT EXISTS public.study_goals (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_target_minutes int NOT NULL DEFAULT 60 CHECK (daily_target_minutes BETWEEN 5 AND 720),
  weekly_target_minutes int NOT NULL DEFAULT 300 CHECK (weekly_target_minutes BETWEEN 15 AND 5040),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

#### 7B. Security Changes (Study RLS, Grants & Extended RPCs)
```sql
ALTER TABLE public.study_subjects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_study_subjects" ON public.study_subjects;
CREATE POLICY "select_own_study_subjects" ON public.study_subjects FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_study_subjects" ON public.study_subjects;
CREATE POLICY "insert_own_study_subjects" ON public.study_subjects FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_study_subjects" ON public.study_subjects;
CREATE POLICY "update_own_study_subjects" ON public.study_subjects FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_study_subjects" ON public.study_subjects;
CREATE POLICY "delete_own_study_subjects" ON public.study_subjects FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON TABLE public.study_subjects FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_subjects TO authenticated;

ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_study_sessions" ON public.study_sessions;
CREATE POLICY "select_own_study_sessions" ON public.study_sessions FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON TABLE public.study_sessions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.study_sessions FROM authenticated;
GRANT SELECT ON TABLE public.study_sessions TO authenticated;

ALTER TABLE public.study_goals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_study_goals" ON public.study_goals;
CREATE POLICY "select_own_study_goals" ON public.study_goals FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_study_goals" ON public.study_goals;
CREATE POLICY "insert_own_study_goals" ON public.study_goals FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_study_goals" ON public.study_goals;
CREATE POLICY "update_own_study_goals" ON public.study_goals FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_study_goals" ON public.study_goals;
CREATE POLICY "delete_own_study_goals" ON public.study_goals FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON TABLE public.study_goals FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_goals TO authenticated;
```
Then execute the updated RPCs + grants + schema reload from `supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql`:
- `save_user_preferences(jsonb, text)` (lines 120–475; adds `studyGoals` persistence)
- `dispatch_stryven_action(text, jsonb, text)` (lines 478–1434; adds `complete_study_session`, fixes `SS_SHADOW_DARK` aura `'abyss'`, adds `DELETE FROM public.study_sessions` in `reset_my_progression`)
- Grants & reload (lines 1436–1443: `NOTIFY pgrst, 'reload schema';`)

#### 7C. Data Transformations
- **None** at migration time. *(Runtime note: `dispatch_stryven_action('reset_my_progression')` deletes only the caller's `study_sessions` rows.)*

#### 7D. Post-Migration Verification Queries (Step 7)
```sql
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_name IN ('study_subjects','study_sessions','study_goals')
ORDER BY table_name;

SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privs
FROM information_schema.table_privileges
WHERE table_schema = 'public' AND table_name IN ('study_subjects','study_sessions','study_goals')
  AND grantee IN ('PUBLIC','anon','authenticated')
GROUP BY table_name, grantee ORDER BY table_name, grantee;

SELECT position('complete_study_session' in pg_get_functiondef(p.oid)) > 0 AS has_study_action
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'dispatch_stryven_action';
```

---

### Step 8 — `20261208000000_study_v3_and_cross_device_sync.sql`
- **Risk Classification:** **Low-Medium Risk**
- **Dependencies:** Step 7 (`20261206000000`) & existing `workout_plans`.
- **Source File:** `supabase/migrations/20261208000000_study_v3_and_cross_device_sync.sql` (147 lines).

#### 8A. Schema Changes (`workout_plans.updated_at`, Extended `study_subjects`, `study_tasks`, `study_revisions`, Realtime)
```sql
ALTER TABLE IF EXISTS public.workout_plans
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE IF EXISTS public.study_subjects
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS target_date date,
  ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'study_subjects'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'study_subjects_priority_check'
  ) THEN
    ALTER TABLE public.study_subjects
      ADD CONSTRAINT study_subjects_priority_check CHECK (priority IN ('low', 'medium', 'high'));
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.study_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.study_subjects(id) ON DELETE SET NULL,
  local_id text,
  title text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (pg_catalog.char_length(description) <= 1000),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  due_date date,
  estimated_minutes int NOT NULL DEFAULT 30 CHECK (estimated_minutes BETWEEN 5 AND 600),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_tasks_user_local_uniq UNIQUE (user_id, local_id)
);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user_due ON public.study_tasks(user_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_study_tasks_subject ON public.study_tasks(user_id, subject_id);

CREATE TABLE IF NOT EXISTS public.study_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.study_subjects(id) ON DELETE SET NULL,
  local_id text,
  topic text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(topic)) BETWEEN 1 AND 120),
  notes text NOT NULL DEFAULT '' CHECK (pg_catalog.char_length(notes) <= 1000),
  next_review_date date NOT NULL DEFAULT CURRENT_DATE,
  last_reviewed_at timestamptz,
  review_count int NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_revisions_user_local_uniq UNIQUE (user_id, local_id)
);

CREATE INDEX IF NOT EXISTS idx_study_revisions_user_due ON public.study_revisions(user_id, next_review_date);
CREATE INDEX IF NOT EXISTS idx_study_revisions_subject ON public.study_revisions(user_id, subject_id);

-- Add all 9 sync tables to supabase_realtime
DO $$
DECLARE
  v_table text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY ARRAY[
      'user_state','profiles','workout_plans','workout_sessions',
      'study_subjects','study_tasks','study_revisions','study_goals','study_sessions'
    ] LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = v_table
      ) THEN
        BEGIN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
        EXCEPTION
          WHEN duplicate_object THEN NULL;
          WHEN undefined_object THEN NULL;
        END;
      END IF;
    END LOOP;
  END IF;
END
$$;
```

#### 8B. Security Changes (`study_tasks` & `study_revisions` RLS & Grants)
```sql
ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_study_tasks" ON public.study_tasks;
CREATE POLICY "select_own_study_tasks" ON public.study_tasks FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_study_tasks" ON public.study_tasks;
CREATE POLICY "insert_own_study_tasks" ON public.study_tasks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_study_tasks" ON public.study_tasks;
CREATE POLICY "update_own_study_tasks" ON public.study_tasks FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_study_tasks" ON public.study_tasks;
CREATE POLICY "delete_own_study_tasks" ON public.study_tasks FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON TABLE public.study_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_tasks TO authenticated;

ALTER TABLE public.study_revisions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_study_revisions" ON public.study_revisions;
CREATE POLICY "select_own_study_revisions" ON public.study_revisions FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_study_revisions" ON public.study_revisions;
CREATE POLICY "insert_own_study_revisions" ON public.study_revisions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_study_revisions" ON public.study_revisions;
CREATE POLICY "update_own_study_revisions" ON public.study_revisions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_study_revisions" ON public.study_revisions;
CREATE POLICY "delete_own_study_revisions" ON public.study_revisions FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON TABLE public.study_revisions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_revisions TO authenticated;
```

#### 8C. Data Transformations
- **None.**

#### 8D. Post-Migration Verification Queries (Step 8)
```sql
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'study_subjects'
  AND column_name IN ('description','priority','target_date','sort_order');

SELECT tablename FROM pg_publication_tables
WHERE pubname = 'supabase_realtime' ORDER BY tablename;

SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_name IN ('study_tasks','study_revisions');
```

---

### Step 9 — `20261209000000_sync_study_xp_and_convergence.sql`
- **Risk Classification:** **Medium Risk**
- **Dependencies:** Steps 7 & 8 (`study_subjects`, `study_sessions`, `study_tasks`, `study_revisions`, `study_goals`).
- **Source File:** `supabase/migrations/20261209000000_sync_study_xp_and_convergence.sql` (1,286 lines).

#### 9A. Schema Changes (`stryven_build_default_state`, `stryven_perform_daily_rollover`, `stryven_touch_updated_at()` Triggers, Realtime)
1. Update `stryven_build_default_state(date, text)` (lines 8–142; adds `studyGoals`, `studySessions`, `totalStudySeconds`, `studyDailyXpDate`, `dailyStudyXp`).
2. Update `stryven_perform_daily_rollover(jsonb, date)` (lines 147–228; resets `dailyStudyXp` & `studyDailyXpDate` while preserving Streak Shield continuity).
3. Create `stryven_touch_updated_at()` & attach `BEFORE UPDATE` triggers across 5 tables:
```sql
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

DO $$
DECLARE
  v_tbl text;
  v_trg text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'workout_plans',
    'study_subjects',
    'study_tasks',
    'study_revisions',
    'study_goals'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'updated_at'
    ) THEN
      v_trg := 'trg_' || v_tbl || '_touch_updated_at';
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', v_trg, v_tbl);
      EXECUTE format(
        'CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.stryven_touch_updated_at()',
        v_trg,
        v_tbl
      );
    END IF;
  END LOOP;
END
$$;
```
4. Re-assert `supabase_realtime` publication (lines 1252–1282) and run `NOTIFY pgrst, 'reload schema';` (line 1285).

#### 9B. Security Changes (Helper Revokes & Converged `dispatch_stryven_action`)
```sql
REVOKE ALL ON FUNCTION public.stryven_build_default_state(date, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_perform_daily_rollover(jsonb, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.stryven_touch_updated_at() FROM PUBLIC, anon, authenticated;
```
Execute `dispatch_stryven_action(text, jsonb, text)` + grants from `supabase/migrations/20261209000000_sync_study_xp_and_convergence.sql` (lines 233–1207).

#### 9C. Data Transformations
- **None.**

#### 9D. Post-Migration Verification Queries (Step 9)
```sql
SELECT event_object_table, trigger_name
FROM information_schema.triggers
WHERE event_object_schema = 'public' AND trigger_name LIKE 'trg_%_touch_updated_at'
ORDER BY event_object_table;

SELECT position('dailyStudyXp' in pg_get_functiondef(p.oid)) > 0 AS has_daily_study_xp
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('stryven_build_default_state','stryven_perform_daily_rollover','dispatch_stryven_action');
```

---

### Step 10 — `20261210000000_recovery_integrity_convergence.sql`
- **Risk Classification:** **High Attention (`workout_plans` convergence) / Additive Safe**
- **Dependencies:** Steps 7–9 + **Section 4 & 5.3 `workout_plans` PK/Unique & legacy policy guard**.
- **Source File:** `supabase/migrations/20261210000000_recovery_integrity_convergence.sql` (503 lines).

#### 10A. Schema Changes (`workout_plans.created_at`, Trigger, Realtime, Schema Reload)
```sql
-- Pre-existing remote table: CREATE TABLE IF NOT EXISTS is a safe no-op; ADD COLUMN IF NOT EXISTS adds created_at non-destructively.
CREATE TABLE IF NOT EXISTS public.workout_plans (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  days jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.workout_plans
  ADD COLUMN IF NOT EXISTS days jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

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

DROP TRIGGER IF EXISTS trg_workout_plans_touch_updated_at ON public.workout_plans;
CREATE TRIGGER trg_workout_plans_touch_updated_at
  BEFORE UPDATE ON public.workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.stryven_touch_updated_at();

DO $$
DECLARE
  v_table text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY ARRAY[
      'user_state','profiles','workout_plans','workout_sessions',
      'study_subjects','study_tasks','study_revisions','study_goals','study_sessions'
    ] LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = v_table
      ) THEN
        BEGIN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
        EXCEPTION
          WHEN duplicate_object THEN NULL;
          WHEN undefined_object THEN NULL;
        END;
      END IF;
    END LOOP;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
```

#### 10B. Security Changes (`workout_plans` RLS/Grants + Cosmetic-Mirroring `save_user_preferences`)
```sql
ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_workout_plans" ON public.workout_plans;
CREATE POLICY "select_own_workout_plans" ON public.workout_plans FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_workout_plans" ON public.workout_plans;
CREATE POLICY "insert_own_workout_plans" ON public.workout_plans FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_workout_plans" ON public.workout_plans;
CREATE POLICY "update_own_workout_plans" ON public.workout_plans FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_workout_plans" ON public.workout_plans;
CREATE POLICY "delete_own_workout_plans" ON public.workout_plans FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.workout_plans FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.workout_plans TO authenticated;

REVOKE ALL ON FUNCTION public.stryven_touch_updated_at() FROM PUBLIC, anon, authenticated;
```
Execute converged `public.save_user_preferences(jsonb, text)` + grants from `supabase/migrations/20261210000000_recovery_integrity_convergence.sql` (lines 65–466; atomically mirrors `avatar`, `avatarColor`, `bannerColor`, `nameColor`, and `theme` into `public.profiles`).

#### 10C. Data Transformations
- **None** at migration time (`created_at` receives `DEFAULT now()`, existing `user_id`, `days`, `updated_at` remain intact).

#### 10D. Post-Migration Verification Queries (Step 10)
```sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'workout_plans'
ORDER BY ordinal_position;

SELECT conname, contype, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conrelid = 'public.workout_plans'::regclass;

SELECT policyname, cmd, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'workout_plans' ORDER BY policyname;

SELECT count(*) AS workout_plans_rows_preserved FROM public.workout_plans;

SELECT position('v_profile_cosmetics_dirty' in pg_get_functiondef(p.oid)) > 0 AS mirrors_profiles
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'save_user_preferences';
```

---

## 7. Final End-to-End Post-Recovery Verification Pack

Run this final SQL Editor audit after Step 10 completes:

```sql
NOTIFY pgrst, 'reload schema';

-- 1. Confirm zero row loss across all pre-existing user tables
SELECT 'profiles' AS tbl, count(*) AS post_rows FROM public.profiles
UNION ALL SELECT 'user_state', count(*) FROM public.user_state
UNION ALL SELECT 'leaderboard', count(*) FROM public.leaderboard
UNION ALL SELECT 'workout_sessions', count(*) FROM public.workout_sessions
UNION ALL SELECT 'workout_plans', count(*) FROM public.workout_plans
UNION ALL SELECT 'shadow_army_state', count(*) FROM public.shadow_army_state;

-- 2. Confirm all 4 client RPCs exist, are SECURITY DEFINER (except hide_my_leaderboard_entry INVOKER),
--    owned by postgres, search_path pinned, and executable ONLY by authenticated
SELECT p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef AS sec_definer,
       p.proconfig AS config,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('dispatch_stryven_action','save_user_preferences','sync_my_leaderboard_entry','hide_my_leaderboard_entry')
ORDER BY p.proname;

-- 3. Confirm ALL 9 realtime tables are published
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY tablename;

-- 4. Confirm anon has ZERO table privileges on protected progression & study tables
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privs
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon')
  AND table_name IN (
    'user_state','leaderboard','workout_sessions','workout_plans','progression_events',
    'study_subjects','study_tasks','study_revisions','study_goals','study_sessions','shadow_army_state'
  )
GROUP BY table_name, grantee;
```

### Live Post-Recovery Verification Checklist
1. **Read-Only PostgREST Probes (`GET /rest/v1/...&limit=0` with `anon`):**
   - `user_state`, `leaderboard`, `workout_sessions`, `workout_plans`, `progression_events`, `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, `study_sessions` should all return `HTTP 401` (`42501 permission denied`) instead of `404 PGRST205`, `400 42703`, or `200 []`.
2. **Signed-In App Smoke Tests:**
   - `[dispatch:daily_reset]` succeeds (`200`) with zero `PGRST202` errors.
   - `[syncLeaderboard]` succeeds (`200`) and Weekly / Best Streak tabs render properly.
   - `save_user_preferences` updates codename/avatar/theme and mirrors cosmetics into `profiles`.
   - `workout_plans` upsert (`onConflict: 'user_id'`) saves and syncs across devices without `42P10`.
   - Study V3 subjects, tasks, revisions, goals, and focus sessions sync across two devices in realtime.
3. **Optional CLI History Bookkeeping (Only after verifying all 10 steps succeeded):**
   If using `supabase` CLI later, record applied versions `20261114000000`–`20261210000000` in `supabase_migrations.schema_migrations` (never marking skipped `20260805*` unless deployed) so `supabase db push` never attempts re-running them.

---

## 8. Non-Destructive Rollback Procedures

- **Rule 1:** **NEVER `DROP TABLE`** on pre-existing user tables (`profiles`, `user_state`, `leaderboard`, `workout_sessions`, `workout_plans`, `shadow_army_state`, `syrox_user_exercises`, `clans*`).
- **Rule 2:** If an error occurs mid-sequence and data was unexpectedly altered, restore directly from the **Supabase PITR / Dashboard backup** or **`stryven_pre_recovery_backup.dump`** (or restore `leaderboard` from `private_recovery_backup.leaderboard_20261211` if rolling back Step 5's URL scrub).
- **Rule 3:** If rolling back DDL/RPC changes safely without losing any existing user rows:
  ```sql
  -- 1. Drop newly added triggers (keep existing tables untouched)
  DROP TRIGGER IF EXISTS trg_enforce_user_state_progression ON public.user_state;
  DROP TRIGGER IF EXISTS trg_enforce_leaderboard_integrity ON public.leaderboard;
  DROP TRIGGER IF EXISTS trg_workout_plans_touch_updated_at ON public.workout_plans;
  DROP TRIGGER IF EXISTS trg_study_subjects_touch_updated_at ON public.study_subjects;
  DROP TRIGGER IF EXISTS trg_study_tasks_touch_updated_at ON public.study_tasks;
  DROP TRIGGER IF EXISTS trg_study_revisions_touch_updated_at ON public.study_revisions;
  DROP TRIGGER IF EXISTS trg_study_goals_touch_updated_at ON public.study_goals;

  -- 2. Drop new RPCs & helpers (does NOT affect table rows)
  DROP FUNCTION IF EXISTS public.dispatch_stryven_action(text, jsonb, text);
  DROP FUNCTION IF EXISTS public.save_user_preferences(jsonb, text);
  DROP FUNCTION IF EXISTS public.sync_my_leaderboard_entry(text);
  DROP FUNCTION IF EXISTS public.hide_my_leaderboard_entry();

  -- 3. Drop newly created tables ONLY if completely empty (0 rows)
  DO $$
  DECLARE
    v_tbl text;
    v_cnt bigint;
  BEGIN
    FOREACH v_tbl IN ARRAY ARRAY[
      'study_revisions','study_tasks','study_sessions','study_subjects','study_goals','progression_events'
    ] LOOP
      IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
        EXECUTE format('SELECT count(*) FROM public.%I', v_tbl) INTO v_cnt;
        IF v_cnt = 0 THEN
          EXECUTE format('DROP TABLE public.%I', v_tbl);
        END IF;
      END IF;
    END LOOP;
  END $$;

  NOTIFY pgrst, 'reload schema';
  ```
