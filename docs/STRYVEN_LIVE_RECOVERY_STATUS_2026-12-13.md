# STRYVEN — Live Recovery & Readiness Status

**Status date:** 2026-12-13  
**Repository:** `asercr7777-pixel/stryven`  
**Production domain:** `https://stryven.vercel.app`  
**Supabase project:** `qpjnxqrkyrfhxvadvhmv`

This report supersedes older recovery notes where their statements about missing migrations or the live schema conflict with the verified state below. Older forensic documents are retained as historical records, not as current instructions.

## 1. Production and source state

- The active application shell is `AegisShell`, imported and rendered by `src/App.tsx`.
- Active authenticated navigation: Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, Settings.
- Settings contains seven categories: Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, and Data & Account.
- No Evolution, Challenges, Extra Quests, Story Mode, or Google sign-in route/button is present in the active navigation/auth UI.
- The latest verified production deployment is commit `b0565b56af4fbf47bc5ec55864a28e74149fb744`, state `READY`, with the `stryven.vercel.app` alias. GitHub Actions for this commit passed. The checked Vercel runtime-error window reported no errors.

## 2. Applied database migrations

The following forward-only migrations are recorded as applied in the connected Supabase project. Repository filenames are aligned to the applied migration versions:

- `20261212134239_restore_server_authoritative_security.sql`
- `20261212134447_index_study_sessions_subject.sql`
- `20261213204340_study_v3_schema_sync_recovery.sql`
- `20261213204827_leaderboard_media_integrity_guard.sql`
- `20261213210446_optimize_study_and_workout_rls.sql`

The existing `20261206000000_study_system_and_leaderboard_convergence` migration was already applied before this recovery work. Do not replay old migrations wholesale: several contain older RPC definitions that could overwrite newer server-authoritative progression logic.

### Verified live schema

- `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, and `study_sessions` exist.
- Study subject/task/revision columns used by `src/hooks/useStudy.ts` are present.
- Study collections have owner-scoped RLS policies and unique `(user_id, local_id)` constraints for idempotent upserts.
- Study task and revision writes were tested inside a rolled-back authenticated transaction; both owner-scoped writes and the `updated_at` trigger passed.
- Study tables and `workout_plans` are included in Supabase Realtime publication.
- `save_user_preferences`, `dispatch_stryven_action`, and `sync_my_leaderboard_entry` exist and are executable by authenticated users. Their SECURITY DEFINER status is intentional for the server-side RPC contract.
- `leaderboard.background_type` and the other extended leaderboard fields exist. PostgREST logged schema-cache reload and load events after the migrations.

### Data preservation

A restricted pre-recovery snapshot exists in schema `stryven_pre_study_v3_backup_20261213`. Live and snapshot row counts matched for all eight copied tables at verification time:

| Table | Live rows | Snapshot rows |
|---|---:|---:|
| profiles | 28 | 28 |
| user_state | 15 | 15 |
| leaderboard | 15 | 15 |
| workout_sessions | 26 | 26 |
| workout_plans | 5 | 5 |
| study_subjects | 2 | 2 |
| study_goals | 1 | 1 |
| study_sessions | 2 | 2 |

The snapshot is intentionally not exposed as an application table. Its missing-primary-key advisor notices are expected for point-in-time copies; do not delete the snapshot as generic cleanup.

## 3. Code stabilization and cleanup

- Removed four confirmed unreferenced/retired source files: the old `SixDayWorkout`, `LandingPreview`, legacy `Navigation`, and legacy `TopBar` components.
- Removed obsolete navigation CSS and the workout hook's legacy Story workout-sync coupling.
- Updated Training plan reconciliation so a meaningful, newer cloud plan is not hidden by a stale local cache; pending local edits remain protected.
- Added regression assertions for the active Training hook and cloud-plan preference.
- Test run after the source cleanup: **97/97 tests passed**; TypeScript typecheck, ESLint, and Vite production build all passed.
- No claim is made that every legacy Story-related state field has been deleted. Old persisted fields/functions remain in the store for compatibility and data preservation; there is no active Story route in navigation.

## 4. Security and performance review

### Completed

- Leaderboard integrity trigger is installed. Internal leaderboard synchronization helpers have an empty search path and are not directly executable by anon/authenticated roles.
- Study task/revision foreign-key indexes were added.
- Study task, revision, and workout-plan RLS policies now use `(SELECT auth.uid())`, preserving the same owner-only semantics while avoiding per-row auth function evaluation.
- Supabase's performance advisor no longer reports the previously identified unindexed Study foreign keys or Study/workout RLS init-plan warnings. Remaining performance notices are 48 unused indexes (INFO) and 12 no-primary-key notices for backup snapshot tables (INFO); do not bulk-delete these.
- Current tracked-source pattern scan found no hard-coded JWT literals, private-key blocks, or obvious long secret assignments. Only `.env.example` is tracked as an env file.
- Vercel Production exposes only the expected public Vite Supabase configuration variable names (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`); the environment listing reported no security issues. Values were not retrieved or written into this report.
- Supabase PostgREST logs in the checked 24-hour window showed no error-like log entries.

### Remaining review items — not blindly changed

- Supabase reports 23 SECURITY DEFINER functions callable by authenticated users; none of the listed functions is executable by anon. The core progression/preferences/leaderboard RPCs verify `auth.uid()`, clan mutation RPCs use manager/leader guards, and legacy SYROX workout RPCs verify the caller. The advisor is a review flag, not proof of a vulnerability. Review each function's authorization and search path before revoking or rewriting it.
- `pg_net` is installed in `public`. Moving an extension can break dependent functions, so it was not moved without a dependency audit.
- Leaked-password protection is not enabled in the current Auth configuration; enabling it is an Auth policy decision and should be confirmed before changing signup behavior.
- Supabase reports unused indexes. Index usage statistics alone are not sufficient reason to drop indexes, especially for infrequent or future query paths. Do not bulk-delete them.
- Backup snapshot tables intentionally lack primary keys and are not part of the live app schema.
- The secret scan covered current tracked source, not the complete Git history or decrypted environment values. Rotate any credential if a real secret is ever found in history.
- The security advisor still flags `pg_net` in `public` and disabled leaked-password protection. Neither was changed: moving the extension needs a dependency audit, and leaked-password protection changes Auth signup policy.
- The remote migration ledger still does not record nine older local migrations (`20261114*`, `20261119*`, `20261203000000`, and `20261208*` through `20261210*`). Some of their effects are superseded by newer applied RPCs and the forward recovery migrations. Do not run `supabase db push` until this legacy history is reconciled; the older `20261209000000` file can overwrite newer progression RPCs.

## 5. Verification limits and next gate

Verified code/build/SQL state does not replace a real authenticated user acceptance test. Before declaring STRYVEN fully release-ready, perform one real account test across two devices:

1. Sign in to the same account on phone and desktop.
2. Create/edit/delete a Study subject, task, and revision on one device; verify the other device receives the changes.
3. Complete a Study session and a Training session; verify XP, history, and Hunter Profile totals converge once.
4. Claim one available rank reward and verify the reward remains claimed after refresh and on the second device.
5. Check Leaderboard extended fields and confirm no schema warning appears.

Do not reset progression, clear user data, drop tables, or replay older migrations as part of this test.
