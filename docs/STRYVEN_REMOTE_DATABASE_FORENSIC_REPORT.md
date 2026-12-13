# STRYVEN — Remote Supabase Migration Forensic Verification Report

**Investigation Mode:** Strictly Read-Only (no SQL executed, no migrations pushed, no records created/modified/deleted)  
**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Target Supabase Project Ref:** `qpjnxqrkyrfhxvadvhmv`  
**Target API Endpoint:** `https://qpjnxqrkyrfhxvadvhmv.supabase.co`  

---

## 1. Executive Summary & Access Scope

### Connected Project Verdict
The application is connected to Supabase project **`qpjnxqrkyrfhxvadvhmv`** (`https://qpjnxqrkyrfhxvadvhmv.supabase.co`). Live read-only PostgREST schema probes prove that the remote database is running an **older, partially out-of-band baseline** while **all 10 modern security, anti-cheat, leaderboard, Study V2/V3, and recovery migrations (`20261114000000` through `20261210000000`) are unapplied/missing remotely**. Additionally, the `20260805*` notification migrations are absent remotely, while several legacy pre-repository tables (`clans`, `clan_members`, `clan_history`, `syrox_user_exercises`, `workout_plans`) and extended `workout_sessions` columns already exist on the remote database.

This directly explains both runtime errors reported in the application:
1. `[dispatch:daily_reset]` -> `PGRST202`: `Could not find the function public.dispatch_stryven_action(p_action, p_payload, p_today_key) in the schema cache`
2. `[syncLeaderboard]` -> `PGRST202`: `Could not find the function public.sync_my_leaderboard_entry(p_today_key) in the schema cache`

### Strict Access & Tooling Boundary
To avoid fabricating or assuming unverified database internals, the exact inspection capabilities available in this container are documented below:

| Capability / Credential | Available Here? | Notes |
|---|---|---|
| Local repository (`supabase/migrations/`, `src/`, `docs/`) | Yes | All 27 local SQL migrations and full client codebase inspected directly. |
| Vite dev runtime env (`http://localhost:3000/src/lib/supabase.ts`) | Yes | Confirmed injected `VITE_SUPABASE_URL` and public `anon` JWT (`ref: qpjnxqrkyrfhxvadvhmv`). |
| Unauthenticated PostgREST `anon` `GET ...?select=...&limit=0` probes | Yes | Safely verifies table existence (`200`/`401`/`400` vs `404 PGRST205`) and column existence (`200` vs `400 42703`) without reading or mutating rows. |
| `supabase` CLI / `~/.supabase` / `SUPABASE_ACCESS_TOKEN` | **No** | Not installed or configured in container. |
| Direct PostgreSQL (`psql`, `pg_dump`, `DATABASE_URL`) | **No** | Not available in container. |
| `SUPABASE_SERVICE_ROLE_KEY` or authenticated user JWT | **No** | Cannot inspect `supabase_migrations.schema_migrations`, `pg_proc`, `pg_policies`, `pg_trigger`, `pg_indexes`, `pg_constraint`, or `pg_publication_tables` directly. |

> **Important methodological note:** PostgREST `GET /rest/v1/` (OpenAPI metadata) returned `HTTP 401` for `anon`, and `OPTIONS /rest/v1/rpc/*` returned `HTTP 200` even for a deliberately nonexistent function (`__nonexistent_probe_fn__`). No `POST` or `GET` RPC requests were executed in order to guarantee zero side effects. Accordingly, Section 7 provides the exact read-only SQL queries the database owner should execute in the Supabase SQL Editor to verify catalog internals (`schema_migrations`, `pg_proc`, `pg_policies`, `pg_trigger`, `pg_indexes`, `pg_constraint`, `supabase_realtime`) prior to running any migration.

---

## 2. Connected Supabase Project Identification

1. **Runtime Client Configuration (`src/lib/supabase.ts` via Vite `vite.config.ts`):**
   - `VITE_SUPABASE_URL` = `https://qpjnxqrkyrfhxvadvhmv.supabase.co`
   - Public `anon` JWT payload decoded locally (token value omitted): `iss: "supabase"`, `ref: "qpjnxqrkyrfhxvadvhmv"`, `role: "anon"`.
   - Note: No `.env` file is stored on disk in the repository root; the platform runtime injects `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` into the Vite process.
2. **Repository Migration Cross-Check:**
   - `supabase/migrations/20260805002511_create_notification_cron_schedule.sql` (line 38) explicitly targets `https://qpjnxqrkyrfhxvadvhmv.supabase.co/functions/v1/send-scheduled-notifications`, confirming `qpjnxqrkyrfhxvadvhmv` is the intended project.
3. **Prior Audit Alignment:**
   - `docs/STRYVEN_COMPLETE_REBUILD_AUDIT.md` (Section 1) likewise identifies `qpjnxqrkyrfhxvadvhmv.supabase.co`.

---

## 3. Verified Live Read-Only Remote Probes (`GET /rest/v1/...&limit=0`)

Every probe below used `GET` with `limit=0` and the public `anon` key against `https://qpjnxqrkyrfhxvadvhmv.supabase.co/rest/v1/`:

| Probe Target | HTTP Status | Error Code | Exact Remote Response / Hint | Verified Forensic Conclusion |
|---|---|---|---|---|
| `GET /rest/v1/` (`application/openapi+json`) | `401` | — | Empty/unauthorized OpenAPI schema | `anon` cannot list tables/RPCs via OpenAPI. |
| `OPTIONS /rest/v1/rpc/__nonexistent_probe_fn__` | `200` | — | Empty `200` response | PostgREST `OPTIONS` does **not** validate RPC existence. |
| `profiles?select=id,username,avatar,avatar_color,banner_color,name_color,theme,created_at&limit=0` | `200` | — | `[]` | Table **EXISTS** with all 8 baseline columns; `anon` still holds `SELECT` grant. |
| `profiles?select=id,...,updated_at&limit=0` | `400` | `42703` | `column profiles.updated_at does not exist` (hint: `profiles.created_at`) | `profiles.updated_at` does **NOT** exist. |
| `profiles?select=timezone&limit=0` | `400` | `42703` | `column profiles.timezone does not exist` | `profiles.timezone` (`20260805005111`) does **NOT** exist. |
| `user_state?select=user_id,state,updated_at&limit=0` | `200` | — | `[]` | Table **EXISTS** with baseline columns; `anon` still holds `SELECT` grant. |
| `user_state?select=progression_epoch&limit=0` | `400` | `42703` | `column user_state.progression_epoch does not exist` | `20261114020000` / `20261119010000` **NOT applied**. |
| `workout_sessions?select=id,user_id,workout_type,duration_seconds,completed_at,started_at,ended_at,exercises_completed,metadata&limit=0` | `200` | — | `[]` | Table **EXISTS** and **all 9 columns already exist**; `anon` still holds `SELECT` grant (`20261114020000` / `20261119010000` revokes **NOT applied**). |
| `leaderboard?select=user_id,username,avatar,xp,level,total_points,streak,discipline_score,tasks_completed,rank_id,rank_name,rank_emoji,aura_color,background_type,background_value,updated_at&limit=0` | `200` | — | `[]` | Table **EXISTS** with all 16 columns from `20260801094509`; `anon` still holds `SELECT` grant (`20261114000000` revoke **NOT applied**). |
| `leaderboard?select=weekly_xp&limit=0` | `400` | `42703` | `column leaderboard.weekly_xp does not exist` | `20261114000000` / `20261206000000` **NOT applied**. |
| `leaderboard?select=week_key&limit=0` | `400` | `42703` | `column leaderboard.week_key does not exist` | `20261114000000` / `20261206000000` **NOT applied**. |
| `leaderboard?select=best_streak&limit=0` | `400` | `42703` | `column leaderboard.best_streak does not exist` | `20261114000000` / `20261206000000` **NOT applied**. |
| `workout_plans?select=user_id,days,updated_at&limit=0` | `401` | `42501` | `permission denied for table workout_plans` | Table **EXISTS** with `user_id`, `days`, `updated_at`, and `anon` access is revoked (`42501`). |
| `workout_plans?select=id&limit=0` | `400` | `42703` | `column workout_plans.id does not exist` | Remote `workout_plans` has **no `id` column**. |
| `workout_plans?select=user_id,days,created_at,updated_at&limit=0` | `400` | `42703` | `column workout_plans.created_at does not exist` (hint: `workout_plans.updated_at`) | Remote `workout_plans` lacks `created_at` (`20261210000000` **NOT applied**). |
| `progression_events?select=id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.progression_events' in the schema cache` | Table **MISSING** (`20261114020000` **NOT applied**). |
| `study_subjects?select=id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.study_subjects' in the schema cache` | Table **MISSING** (`20261206000000` **NOT applied**). |
| `study_tasks?select=id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.study_tasks' in the schema cache` | Table **MISSING** (`20261208000000` **NOT applied**). |
| `study_revisions?select=id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.study_revisions' in the schema cache` | Table **MISSING** (`20261208000000` **NOT applied**). |
| `study_goals?select=user_id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.study_goals' in the schema cache` | Table **MISSING** (`20261206000000` **NOT applied**). |
| `study_sessions?select=id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.study_sessions' in the schema cache` | Table **MISSING** (`20261206000000` **NOT applied**). |
| `shadow_army_state?select=user_id,roster,formation,essence_spent,updated_at&limit=0` | `401` | `42501` | `permission denied for table shadow_army_state` | Table **EXISTS** remotely with `anon` revoked (`20261030105248` applied). |
| `syrox_user_exercises?select=id,user_id,name,category&limit=0` | `200` | — | `[]` | Legacy table **EXISTS** remotely (`anon` holds `SELECT` grant). |
| `reminders?select=id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.reminders' in the schema cache` | Table **MISSING** (`20260805002159` **NOT applied**). |
| `notification_settings?select=user_id&limit=0` | `404` | `PGRST205` | `Could not find the table 'public.notification_settings' in the schema cache` | Table **MISSING** (`20260805002159` **NOT applied**). |
| `clans?select=id&limit=0` | `200` | — | `[]` | Pre-snapshot / legacy table **EXISTS** remotely. |
| `clan_members?select=id&limit=0` | `400` | `42703` | `column clan_members.id does not exist` | Pre-snapshot / legacy `clan_members` **EXISTS** remotely (without an `id` column). |
| `clan_history?select=id&limit=0` | `200` | — | `[]` | Pre-snapshot / legacy `clan_history` **EXISTS** remotely. |
| `syrox_sessions`, `syrox_exercises`, `syrox_sets` | `404` | `PGRST205` | Table not found in schema cache | Not present remotely under these names. |

---

## 4. Complete Local vs. Remote Migration Matrix (All 27 Local Migrations)

All 27 files in `supabase/migrations/` were inspected in full.

| # | Migration Timestamp & File | Primary Objects Defined / Modified | Remote Status | Evidence / Notes |
|---|---|---|---|---|
| 1 | `20260801094443_create_leaderboard.sql` | `leaderboard` (`device_id` PK) + `anon_*` policies + 3 indexes | **Superseded / Replaced** | Remote `leaderboard` uses `user_id` schema (from #2), not `device_id`. |
| 2 | `20260801094509_create_auth_profiles_and_state.sql` | `profiles`, `user_state`, `workout_sessions`, rebuilds `leaderboard` (`user_id` PK), owner RLS | **Schema Present (Baseline Applied)** | All 4 tables exist remotely (`200 []`). **CRITICAL:** contains `DROP TABLE IF EXISTS leaderboard;` — never re-run! |
| 3 | `20260801094527_create_background_storage_bucket.sql` | `storage.buckets` (`backgrounds`) + 4 `storage.objects` policies | **Unverified via REST** | Storage bucket/policies require SQL Editor check (`storage.buckets` / `pg_policies`). |
| 4 | `20260801094541_security_fixes_rls_and_constraints.sql` | `workout_sessions` UPDATE policy, `profiles_username_unique_key`, MIME-restricted `storage.objects` policies | **Unverified via REST** | Check `pg_constraint` & `pg_policies` in SQL Editor. |
| 5 | `20260801094551_remove_backgrounds_public_read_policy.sql` | Drops `backgrounds_public_read` policy on `storage.objects` | **Unverified via REST** | Check `pg_policies` on `storage.objects`. |
| 6 | `20260802160215_fix_background_storage_select_policy.sql` | Adds `backgrounds_select_own` policy on `storage.objects` | **Unverified via REST** | Check `pg_policies` on `storage.objects`. |
| 7 | `20260804225441_create_profile_trigger.sql` | `handle_new_user()` + trigger `on_auth_user_created` on `auth.users` | **Unverified via REST** | Check `pg_trigger` on `auth.users` & `pg_proc`. |
| 8 | `20260805002159_create_reminders_and_notification_settings.sql` | `reminders`, `notification_settings`, `bump_updated_at()`, triggers | **Missing Remotely** | Both tables return `404 PGRST205`. (Notifications/OneSignal were removed from app.) |
| 9 | `20260805002511_create_notification_cron_schedule.sql` | Enables `pg_cron`/`pg_net`, schedules `send-scheduled-notifications-job` | **Likely Missing / Orphaned** | Depends on unused Edge Function (`reminders`/`notification_settings` missing). Check `cron.job`. |
| 10 | `20260805005111_add_timezone_columns.sql` | Adds `timezone` to `notification_settings`, `reminders`, `profiles` | **Missing Remotely** | `profiles.timezone` returns `400 42703`; other two tables `404 PGRST205`. |
| 11 | `20261017170655_harden_anon_access_to_workout_rpcs.sql` | `REVOKE`/`GRANT` on legacy `syrox_*` RPCs (`syrox_complete_set`, etc.) | **Unverified via REST** | Targets pre-snapshot `syrox_*` functions; inspect `pg_proc` in SQL Editor. |
| 12 | `20261017170932_restrict_direct_clan_score_refresh.sql` | `REVOKE EXECUTE` on `refresh_clan_season_score(uuid)` from `authenticated` | **Unverified via REST** | `clans` exists remotely; inspect `pg_proc` ACLs in SQL Editor. |
| 13 | `20261017172815_harden_leave_clan_membership_check.sql` | `CREATE OR REPLACE FUNCTION public.leave_clan(uuid)` | **Unverified via REST** | `clans`/`clan_members`/`clan_history` exist remotely; inspect `pg_proc` in SQL Editor. |
| 14 | `20261023104904_harden_leaderboard_rls_20261023.sql` | Drops `anon_*` leaderboard policies; creates `auth_*` policies | **Unverified via REST** | Verify `pg_policies` on `public.leaderboard` in SQL Editor. |
| 15 | `20261023105903_revoke_legacy_syrox_complete_set_20261023.sql` | `REVOKE EXECUTE` on 8-arg `syrox_complete_set` from `authenticated` | **Unverified via REST** | Inspect `pg_proc` in SQL Editor. |
| 16 | `20261030103942_add_shadow_army_state_rpc.sql` | `save_shadow_army_state(jsonb, jsonb, int)` writing to `user_state` | **Superseded** | Superseded by #17 (`shadow_army_state` table) and later revoked by #22. |
| 17 | `20261030105248_create_shadow_army_state_table.sql` | `shadow_army_state` table + RLS + `REVOKE anon` + updated `save_shadow_army_state` | **Applied Remotely (Table Present)** | `shadow_army_state` returns `401 42501` (`anon` denied), matching lines 28–29. |
| 18 | `20261114000000_leaderboard_weekly_and_streak_integrity.sql` | Adds `weekly_xp`, `week_key`, `best_streak` + 4 CHECK constraints + `leaderboard_weekly_xp_desc_idx` + `REVOKE INSERT/UPDATE` from `authenticated` & `ALL` from `anon` | **Missing Remotely** | `weekly_xp`, `week_key`, `best_streak` all return `400 42703`; `anon` still gets `200 []` on `leaderboard`. |
| 19 | `20261114010000_leaderboard_and_state_integrity_hardening.sql` | `stryven_*` helpers, `enforce_user_state_progression` & `enforce_leaderboard_integrity` triggers, `sync_my_leaderboard_entry(text)`, `hide_my_leaderboard_entry()`, CHECKs | **Missing Remotely** | Depends on #18 columns; `sync_my_leaderboard_entry(p_today_key)` fails with `PGRST202`. |
| 20 | `20261114020000_server_authoritative_user_state_anticheat.sql` | `progression_events` table, `user_state.progression_epoch`, `workout_sessions` extra cols, revokes direct client writes on `user_state` & `workout_sessions` and `anon` `ALL`, `save_user_preferences`, `dispatch_stryven_action` | **Missing Remotely** | `progression_events` returns `404 PGRST205`; `user_state.progression_epoch` returns `400 42703`; `anon` still gets `200 []`; `dispatch_stryven_action` fails with `PGRST202`. |
| 21 | `20261119000000_handle_new_user_username_conflict_and_guards.sql` | Hardens `handle_new_user()` username collision loop + revokes public/auth execute | **Unverified via REST (Superseded by #22)** | Inspect `pg_proc` for `handle_new_user`; apply cleanly in order (#22 re-asserts it). |
| 22 | `20261119010000_security_blocker_remediation.sql` | Convergence: `progression_epoch`, `workout_sessions` REVOKE, leaderboard URL scrub, conditional revoke of `save_shadow_army_state`, pinned `search_path = ''`, converged `save_user_preferences`, `dispatch_stryven_action`, `sync_my_leaderboard_entry` | **Missing Remotely** | `user_state.progression_epoch` missing (`42703`); `anon` still gets `200 []` on `workout_sessions`; RPCs missing (`PGRST202`). |
| 23 | `20261203000000_fix_streak_shield_rollover.sql` | Replaces `stryven_perform_daily_rollover(jsonb, date)` to advance `lastActiveDate` on shield consumption | **Missing / Depends on #20–#22** | Modifies function introduced in #20 (`20261114020000`); superseded later by #26. |
| 24 | `20261206000000_study_system_and_leaderboard_convergence.sql` | Adds `study_subjects`, `study_sessions`, `study_goals`; converges `leaderboard` columns; extends `save_user_preferences` (`studyGoals`) & `dispatch_stryven_action` (`complete_study_session`, fixes `'abyss'` reward); `NOTIFY pgrst, 'reload schema'` | **Missing Remotely** | All 3 `study_*` tables return `404 PGRST205`; `leaderboard.weekly_xp`/`best_streak` return `400 42703`. |
| 25 | `20261208000000_study_v3_and_cross_device_sync.sql` | Adds `workout_plans.updated_at`, extends `study_subjects` (`description`, `priority`, `target_date`, `sort_order`), creates `study_tasks` & `study_revisions`, adds 9 tables to `supabase_realtime` | **Missing Remotely** | `study_subjects`, `study_tasks`, `study_revisions` all return `404 PGRST205`. |
| 26 | `20261209000000_sync_study_xp_and_convergence.sql` | Updates `stryven_build_default_state`, `stryven_perform_daily_rollover`, `dispatch_stryven_action` (`dailyStudyXp`/`studyDailyXpDate`), adds `stryven_touch_updated_at()` triggers on 5 tables, re-asserts `supabase_realtime`, `NOTIFY pgrst` | **Missing Remotely** | Depends on `study_subjects`, `study_sessions`, `study_tasks`, `study_revisions`, `study_goals`, `progression_events` — all `404 PGRST205`. |
| 27 | `20261210000000_recovery_integrity_convergence.sql` | `CREATE TABLE IF NOT EXISTS workout_plans` + `created_at`/`updated_at` + owner RLS + trigger, converges `save_user_preferences` to atomically mirror cosmetics into `profiles`, re-asserts `supabase_realtime`, `NOTIFY pgrst` | **Missing Remotely** | `workout_plans.created_at` returns `400 42703`. |

### Remote Objects Created Outside Local `supabase/migrations/` (Historical / Out-of-Band Drift)
Live probes confirmed the following objects already exist on remote `qpjnxqrkyrfhxvadvhmv` despite having no `CREATE TABLE` / `ADD COLUMN` in earlier local migrations:
- `public.workout_plans` (`user_id`, `days`, `updated_at`; `401 42501` for `anon`; no `id` or `created_at`) — predates `20261210000000`.
- `public.syrox_user_exercises` (`id`, `user_id`, `name`, `category`; `200 []` for `anon`) — legacy Syrox catalog table.
- `public.clans`, `public.clan_members`, `public.clan_history` — legacy Syrox clan tables.
- `public.workout_sessions` columns `started_at`, `ended_at`, `exercises_completed`, `metadata` — already present remotely (`200 []`) even though `20261114020000` has not been applied (likely carried over from legacy `syrox` schema before `20260801094509`'s `CREATE TABLE IF NOT EXISTS`, or applied manually).

---

## 5. Detailed Table & Column Structure Audit

| Table | Local Target State (`20260801`–`20261210`) | Remote Verified State | Discrepancies & Impact |
|---|---|---|---|
| `public.workout_plans` | `user_id uuid PK`, `days jsonb`, `created_at timestamptz`, `updated_at timestamptz`; owner RLS + `trg_workout_plans_touch_updated_at` (`20261208`/`20261210`) | **EXISTS** (`401 42501` to `anon`). Has `user_id`, `days`, `updated_at`. Lacks `id` (`42703`) and `created_at` (`42703`). | Missing `created_at`, `trg_workout_plans_touch_updated_at`, and possibly `supabase_realtime` membership. **Critical pre-flight check:** verify via SQL Editor whether `user_id` already has a `PRIMARY KEY` or `UNIQUE` constraint (`onConflict: 'user_id'` in `useWorkoutSplit.ts` / `useStore.ts` requires it, and `20261210000000`'s `CREATE TABLE IF NOT EXISTS` is a no-op if the table exists). |
| `public.user_state` | `user_id uuid PK`, `state jsonb`, `updated_at timestamptz`, `progression_epoch int`; `SELECT`-only for `authenticated`, `anon` revoked, `trg_enforce_user_state_progression` (`20261114020000`/`20261119010000`) | **EXISTS** (`200 []` to `anon`). Has `user_id`, `state`, `updated_at`. Missing `progression_epoch` (`42703`). | Missing `progression_epoch`, `user_state_is_json_object` constraint, `trg_enforce_user_state_progression`, and `REVOKE ALL FROM PUBLIC, anon` / write `REVOKE` from `authenticated`. |
| `public.profiles` | `id uuid PK`, `username`, `avatar`, `avatar_color`, `banner_color`, `name_color`, `theme`, `created_at` (`20260801094509`); `profiles_username_unique_key` (`20260801094541`); (`timezone` only in `20260805005111`) | **EXISTS** (`200 []` to `anon`). Exact 8 columns from `20260801094509` exist. Missing `timezone` (`42703`) and `updated_at` (`42703`, not used in local schema either). | Core columns match `20260801094509` and `20261210000000` `save_user_preferences`. Verify `profiles_username_unique_key` and `on_auth_user_created` trigger in SQL Editor. |
| `public.workout_sessions` | `id`, `user_id`, `workout_type`, `duration_seconds`, `completed_at`, `started_at`, `ended_at`, `exercises_completed`, `metadata`; `workout_sessions_duration_bounds` CHECK; `SELECT`-only (`20261114010000`/`20261114020000`/`20261119010000`) | **EXISTS** (`200 []` to `anon`). **All 9 columns already exist.** | Schema columns match target state, **but** `anon` still holds `SELECT` grant (`200 []`) and client write revocation / duration constraint are unapplied until `20261114010000`–`20261119010000` run. |
| `public.study_subjects` | `id`, `user_id`, `local_id`, `title`, `color`, `weekly_target_minutes`, `archived`, `created_at`, `updated_at` (`20261206`) + `description`, `priority`, `target_date`, `sort_order` (`20261208`) | **MISSING (`404 PGRST205`)** | Entire Study V2/V3 subject persistence fails cloud sync until `20261206` + `20261208` + `20261209` are applied. |
| `public.study_tasks` | `id`, `user_id`, `subject_id`, `local_id`, `title`, `description`, `priority`, `status`, `due_date`, `estimated_minutes`, `completed_at`, `created_at`, `updated_at` (`20261208`) | **MISSING (`404 PGRST205`)** | Study Tasks cloud CRUD fails until `20261208` + `20261209` are applied. |
| `public.study_revisions` | `id`, `user_id`, `subject_id`, `local_id`, `topic`, `notes`, `next_review_date`, `last_reviewed_at`, `review_count`, `created_at`, `updated_at` (`20261208`) | **MISSING (`404 PGRST205`)** | Study Revisions cloud CRUD fails until `20261208` + `20261209` are applied. |
| `public.study_goals` | `user_id PK`, `daily_target_minutes`, `weekly_target_minutes`, `updated_at` (`20261206`) | **MISSING (`404 PGRST205`)** | Study Goals sync & `save_user_preferences` `studyGoals` branch require `20261206` + `20261209`. |
| `public.study_sessions` | `id`, `user_id`, `subject_id`, `local_id`, `subject_title`, `subject_color`, `duration_seconds`, `started_at`, `ended_at`, `date_key`, `xp_awarded`, `notes`, `created_at` (`20261206`) | **MISSING (`404 PGRST205`)** | Study Focus session logging & `complete_study_session` RPC require `20261206` + `20261209`. |
| `public.leaderboard` | `20260801094509` 16 columns + `weekly_xp`, `week_key`, `best_streak` + 4 CHECK constraints + `trg_enforce_leaderboard_integrity` + `SELECT`/`DELETE`-only (`20261114000000`/`20261114010000`) | **EXISTS** (`200 []` to `anon`). All 16 base columns present; **missing** `weekly_xp`, `week_key`, `best_streak` (`42703`). | Weekly Momentum & Best Streak tabs fall back to degraded mode (`Leaderboard.tsx`); `anon` still holds `SELECT` grant; server-authoritative sync RPCs missing. |
| `public.progression_events` | Immutable audit & idempotency ledger (`20261114020000`) | **MISSING (`404 PGRST205`)** | Required by `dispatch_stryven_action` (`complete_core_task`, `complete_custom_task`, `save_workout_session`, `complete_study_session`, etc.). |
| `public.syrox_user_exercises` | Legacy read-only exercise lookup (`useWorkoutSplit.ts:343`) | **EXISTS** (`200 []` to `anon`) | Legacy table present; verify RLS/grants so `anon` cannot read rows if any exist. |
| `public.shadow_army_state` | `user_id`, `roster`, `formation`, `essence_spent`, `updated_at` (`20261030105248`) | **EXISTS** (`401 42501` to `anon`) | Matches `20261030105248` (`anon` revoked). |
| `public.reminders`, `public.notification_settings` | Notification system (`20260805002159`, `20260805005111`) | **MISSING (`404 PGRST205`)** | Unused by current app (OneSignal removed); no migration in `20261023`–`20261210` references them. |

---

## 6. RPC Verification & Root-Cause Analysis of `PGRST202` Errors

### Client-Invoked RPCs (`src/`)
Codebase scan (`grep -rnE "\.rpc\(" src/`) confirms the active frontend invokes exactly **four** RPCs (all Study CRUD and Training Split persistence use direct authenticated table queries under RLS, plus `dispatch_stryven_action` / `save_user_preferences`):

| RPC Name & Signature | Latest Definition in Repo | Caller Location(s) | Remote Evidence |
|---|---|---|---|
| `public.dispatch_stryven_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_today_key text DEFAULT NULL)` | `20261209000000` | `src/store/useStore.ts:605` | **MISSING** — Live app error `PGRST202` on `(p_action, p_payload, p_today_key)`; `progression_events` dependency missing (`PGRST205`). |
| `public.save_user_preferences(p_patch jsonb DEFAULT '{}'::jsonb, p_today_key text DEFAULT NULL)` | `20261210000000` | `src/store/useStore.ts:440` | **MISSING** — Documented `404 PGRST202` in `docs/STRYVEN_COMPLETE_REBUILD_AUDIT.md`; `study_goals` dependency missing (`PGRST205`). Verify in `pg_proc`. |
| `public.sync_my_leaderboard_entry(p_today_key text DEFAULT NULL)` | `20261119010000` | `src/store/useStore.ts:752` | **MISSING** — Live app error `PGRST202` on `(p_today_key)`; `leaderboard.weekly_xp`/`week_key`/`best_streak` dependencies missing (`42703`). |
| `public.hide_my_leaderboard_entry()` | `20261114010000` / `20261119010000` | `src/store/useStore.ts:733` | **Likely MISSING** — Introduced in `20261114010000` alongside `sync_my_leaderboard_entry` (client falls back to `.from('leaderboard').delete()`). Verify in `pg_proc`. |

### Internal Helpers, Triggers & Legacy RPCs (Verify in `pg_proc`)
- **Internal progression/trigger functions (`20261114010000`–`20261210000000`, all `REVOKE ALL FROM PUBLIC, anon, authenticated`):** `stryven_level_from_xp(bigint)`, `stryven_iso_week_key(date)`, `stryven_try_parse_date(text)`, `stryven_try_parse_bigint(text, bigint)`, `stryven_try_parse_int(text, int)`, `stryven_build_default_state(date, text)`, `stryven_canonical_core_task_points(text)`, `stryven_resolve_today(text)`, `stryven_count_total_quests(jsonb, text)`, `stryven_perform_daily_rollover(jsonb, date)`, `stryven_apply_reward_and_streak(jsonb, date, bigint, bigint, bigint, boolean, boolean)`, `enforce_user_state_progression()`, `enforce_leaderboard_integrity()`, `stryven_touch_updated_at()`.
- **Auth trigger:** `public.handle_new_user()` (must be upgraded via `20261119000000` + `20261119010000` to prevent signup collisions on `profiles_username_unique_key`).
- **Legacy RPCs:** `save_shadow_army_state(jsonb, jsonb, integer)` (revoked from `authenticated` in `20261119010000`), `syrox_*`, `refresh_clan_season_score`, `leave_clan` — check existence/ACLs in `pg_proc`.

### Exact Root Cause of Reported `PGRST202` Errors
1. **`dispatch_stryven_action(p_action, p_payload, p_today_key)` (`PGRST202`):** First created in `20261114020000` and updated in `20261119010000`, `20261206000000`, and `20261209000000`. Its required companion table `public.progression_events` (`404 PGRST205`) and column `user_state.progression_epoch` (`400 42703`) do not exist remotely, proving `20261114020000`+ were never applied to `qpjnxqrkyrfhxvadvhmv`.
2. **`sync_my_leaderboard_entry(p_today_key)` (`PGRST202`):** First created in `20261114010000` and updated in `20261119010000`. Its required companion columns `leaderboard.weekly_xp`, `leaderboard.week_key`, and `leaderboard.best_streak` (`20261114000000`) all return `400 42703` remotely, proving `20261114000000` and `20261114010000` were never applied.

---

## 7. RLS, Grants, Triggers, Indexes, Constraints & Realtime Publication

### Verified via Live `anon` Probes
- **`anon` `SELECT` privilege STILL GRANTED (security hardening gap until `20261114*`–`20261119*` apply):**
  - `user_state`, `profiles`, `workout_sessions`, `leaderboard`, `syrox_user_exercises`, `clans`, `clan_history` all returned `HTTP 200 []` to `anon` (RLS hides rows if policies restrict to `authenticated`, **but** table-level `SELECT` privilege was never revoked from `anon` on `user_state`, `workout_sessions`, `leaderboard` as required by `20261114000000` & `20261114020000`).
- **`anon` privilege ALREADY REVOKED:**
  - `workout_plans` and `shadow_army_state` both returned `HTTP 401` (`42501 permission denied`).

### Required Read-Only SQL Editor Pre-Flight Audit Pack
Because `pg_catalog` and `supabase_migrations` are inaccessible from this container, run this **read-only** query block in the Supabase Dashboard **SQL Editor** for project `qpjnxqrkyrfhxvadvhmv` before running any DDL:

```sql
-- 1. Remote migration history (may not exist or may contain legacy timestamps)
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- 2. All public tables + row counts estimate + RLS enabled status
SELECT c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced,
       c.reltuples::bigint AS approx_rows
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

-- 3. Exact column structure for critical tables
SELECT table_name, ordinal_position, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'user_state', 'leaderboard', 'workout_sessions', 'workout_plans',
    'syrox_user_exercises', 'shadow_army_state', 'progression_events',
    'study_subjects', 'study_tasks', 'study_revisions', 'study_goals', 'study_sessions'
  )
ORDER BY table_name, ordinal_position;

-- 4. Existing functions & signatures (check RPCs + handle_new_user + legacy syrox/clan)
SELECT p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef AS security_definer,
       p.proconfig AS config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname, args;

-- 5. Active RLS policies across public & storage.objects
SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE (schemaname = 'public')
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

-- 6. Table privilege grants for anon & authenticated
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.table_privileges
WHERE table_schema = 'public' AND grantee IN ('PUBLIC', 'anon', 'authenticated')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;

-- 7. Constraints & indexes (CRITICAL: inspect workout_plans & profiles!)
SELECT conrelid::regclass AS table_name, conname, contype, pg_get_constraintdef(oid) AS def
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
ORDER BY table_name::text, conname;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 8. Triggers on public tables + auth.users
SELECT event_object_schema, event_object_table, trigger_name, action_timing, event_manipulation, action_statement
FROM information_schema.triggers
WHERE event_object_schema IN ('public', 'auth')
ORDER BY event_object_schema, event_object_table, trigger_name;

-- 9. Supabase Realtime publication membership
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY tablename;

-- 10. Pre-flight data integrity checks (must be reviewed before applying migrations)
SELECT 'workout_plans_dup_users' AS check_name, count(*) AS issue_count
FROM (SELECT user_id FROM public.workout_plans GROUP BY user_id HAVING count(*) > 1) d
UNION ALL
SELECT 'profiles_dup_lower_username', count(*)
FROM (SELECT lower(username) FROM public.profiles GROUP BY 1 HAVING count(*) > 1) p
UNION ALL
SELECT 'users_missing_profile', count(*)
FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE p.id IS NULL
UNION ALL
SELECT 'workout_sessions_bad_duration', count(*)
FROM public.workout_sessions WHERE duration_seconds < 0 OR duration_seconds > 86400;
```

---

## 8. Recommended Chronological Migration Execution Plan

> **DO NOT run blanket `supabase db push`!**  
> `20260801094509_create_auth_profiles_and_state.sql` contains `DROP TABLE IF EXISTS leaderboard;` (line 144), and `20260805002511` schedules a `pg_cron` job for removed notifications. If `supabase_migrations.schema_migrations` is missing earlier entries, a blanket push could fail or **destroy live leaderboard data**.

### Step 0 — Pre-Flight Inspection
Run the 10 read-only SQL queries in Section 7 and verify:
1. Whether `public.workout_plans` already has a `PRIMARY KEY` or `UNIQUE` constraint/index on `user_id` (required by `upsert(..., { onConflict: 'user_id' })` in `useWorkoutSplit.ts` & `useStore.ts`).
2. Whether `workout_plans` has `0` duplicate `user_id` rows.
3. Whether `profiles` has `0` duplicate `lower(username)` rows (note: `save_user_preferences` rejects updates if another user holds the same `lower(username)`, and `profiles_username_unique_key` enforces exact uniqueness).
4. Whether any `auth.users` rows lack a `profiles` row (`handle_new_user()` backstop).

### Step 1 — Mandatory Backups (Before Any Write)
Take **both** a platform backup and a local logical backup (see Section 9).

### Step 2 — Pre-Migration Fix (Only If Step 0 Shows `workout_plans.user_id` Has No PK/Unique Index)
Because `workout_plans` already exists remotely, `20261210000000`'s `CREATE TABLE IF NOT EXISTS public.workout_plans (user_id uuid PRIMARY KEY ...)` will be skipped. If Step 0 query #7 shows **no** `PRIMARY KEY` or `UNIQUE` index on `public.workout_plans(user_id)`, deduplicate any duplicate rows first (keeping latest `updated_at`), then run:
```sql
CREATE UNIQUE INDEX IF NOT EXISTS workout_plans_user_id_uniq ON public.workout_plans (user_id);
```

### Step 3 — Apply Pending Migrations in Exact Chronological Order
Execute the 10 pending migrations **sequentially** (e.g., inside individual reviewed runs in Supabase SQL Editor or targeted migration execution), verifying zero errors after each file:

1. `supabase/migrations/20261114000000_leaderboard_weekly_and_streak_integrity.sql` *(adds `weekly_xp`, `week_key`, `best_streak`, `NOT VALID` CHECK constraints, weekly index, revokes `anon` & client `leaderboard` writes)*
2. `supabase/migrations/20261114010000_leaderboard_and_state_integrity_hardening.sql` *(creates `stryven_*` helpers, `enforce_user_state_progression`, `enforce_leaderboard_integrity`, `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`, `NOT VALID` duration/JSON object constraints)*
3. `supabase/migrations/20261114020000_server_authoritative_user_state_anticheat.sql` *(creates `progression_events`, adds `user_state.progression_epoch`, revokes direct writes on `user_state`/`workout_sessions` + `anon` privileges, creates `save_user_preferences` & `dispatch_stryven_action`)*
4. `supabase/migrations/20261119000000_handle_new_user_username_conflict_and_guards.sql` *(hardens `handle_new_user()` against signup username collisions)*
5. `supabase/migrations/20261119010000_security_blocker_remediation.sql` *(scrubs invalid `leaderboard` media URLs, revokes legacy `save_shadow_army_state`, pins `search_path = ''`, converges helpers & RPCs)*
6. `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql` *(updates `stryven_perform_daily_rollover` Streak Shield continuity)*
7. `supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql` *(creates `study_subjects`, `study_sessions`, `study_goals`, extends `save_user_preferences` & `dispatch_stryven_action` with `complete_study_session`, reloads PostgREST)*
8. `supabase/migrations/20261208000000_study_v3_and_cross_device_sync.sql` *(extends `study_subjects`, creates `study_tasks` & `study_revisions`, adds 9 tables to `supabase_realtime`)*
9. `supabase/migrations/20261209000000_sync_study_xp_and_convergence.sql` *(adds `dailyStudyXp`/`studyDailyXpDate` rollover & `stryven_touch_updated_at` triggers across `workout_plans`, `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, reloads PostgREST)*
10. `supabase/migrations/20261210000000_recovery_integrity_convergence.sql` *(adds `workout_plans.created_at` + owner RLS + trigger, converges `save_user_preferences` to mirror cosmetics to `profiles`, re-asserts `supabase_realtime`, reloads PostgREST)*

*(Optional bookkeeping if using Supabase CLI later: after verifying all 10 succeeded, record versions `20261114000000`–`20261210000000` in `supabase_migrations.schema_migrations` or `supabase migration repair --status applied` after verifying baseline history.)*

### Step 4 — Schema Cache Reload & Post-Apply Verification
Run after Step 3 completes:
```sql
NOTIFY pgrst, 'reload schema';

-- Verify the 4 client RPCs exist and are executable ONLY by authenticated/service roles
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('dispatch_stryven_action', 'save_user_preferences', 'sync_my_leaderboard_entry', 'hide_my_leaderboard_entry');

-- Verify all 9 realtime tables are published
SELECT tablename FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY tablename;
```
Then confirm via read-only `anon` probes (`GET /rest/v1/...&limit=0`) that `user_state`, `profiles`, `workout_sessions`, `leaderboard`, `progression_events`, `workout_plans`, `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, and `study_sessions` no longer return `404 PGRST205` or `400 42703`, and in the signed-in app verify `[dispatch:daily_reset]` and `[syncLeaderboard]` succeed with `200`.

---

## 9. Backup Requirements, Risks & Rollback Plan

### Backup Requirements
Before executing any migration against `qpjnxqrkyrfhxvadvhmv`:
1. **Supabase Dashboard Backup / PITR:** Verify a fresh daily backup or Point-in-Time Recovery restore point is available in Supabase Project Settings -> Backups.
2. **Logical `pg_dump` Snapshot:** Export schema + data using the database connection string (`pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" -f stryven_pre_recovery_20261211.dump`), plus a plain SQL copy of `public` user data tables (`profiles`, `user_state`, `leaderboard`, `workout_sessions`, `workout_plans`, `shadow_army_state`, `syrox_user_exercises`, `clans`, `clan_members`, `clan_history`).

### Risk Assessment & Mitigations

| Risk | Likelihood | Impact | Mitigation / Safe Handling |
|---|---|---|---|
| Running `20260801*` or blanket `supabase db push` drops `leaderboard` | High if `schema_migrations` drifted | **Critical (Data Loss)** | Apply **only** `20261114000000`–`20261210000000` explicitly; never re-run `20260801094509`. |
| `workout_plans` missing PK/unique index on `user_id` | Medium | High (`upsert onConflict: 'user_id'` fails at runtime) | Inspect `pg_indexes`/`pg_constraint` in Step 0; create `workout_plans_user_id_uniq` if missing before `20261210000000`. |
| Existing `user_state` or `leaderboard` rows violate new bounds | Low | Low (handled) | All new `CHECK` constraints use `NOT VALID` (`20261114000000`, `20261114010000`), and `20261119010000` scrubs invalid `leaderboard` URLs cleanly without deleting rows. |
| Users lack a `profiles` row or have legacy `dailyXp > 10000` | Low–Medium | Low | `enforce_user_state_progression` preserves legacy rows and clamps `dailyXp` safely; `save_user_preferences` in `20261210000000` auto-inserts missing `profiles` rows safely with collision fallback. |
| `20260805*` accidentally applied | Low | Medium (unwanted cron calls) | Skip `20260805*` unless notifications Edge Function is intentionally deployed. |

### Rollback Plan (Non-Destructive)
- **Never run `DROP TABLE` on pre-existing tables (`profiles`, `user_state`, `leaderboard`, `workout_sessions`, `workout_plans`, `shadow_army_state`, `syrox_user_exercises`, `clans*`).**
- **If an error occurs mid-sequence:** Stop immediately, restore from the pre-migration `pg_dump` / Supabase PITR snapshot if state diverged, or roll back only newly added objects:
  1. Remove newly added tables only if empty (`COUNT(*) = 0`): `study_revisions`, `study_tasks`, `study_sessions`, `study_subjects`, `study_goals`, `progression_events`.
  2. Drop newly added triggers/functions (`trg_enforce_user_state_progression`, `trg_enforce_leaderboard_integrity`, `trg_*_touch_updated_at`, `dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`, `stryven_*`) and restore prior grants (`GRANT SELECT, INSERT, UPDATE, DELETE ON ... TO authenticated`) if reverting to legacy client-write mode.
  3. Run `NOTIFY pgrst, 'reload schema';` after any rollback change.
