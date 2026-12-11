# STRYVEN Data Recovery & Sync Repair

Date: 2026-12-12
Branch: `main`

## Scope repaired

- Added the missing progression ledger `public.progression_events` with a per-user/action/idempotency unique constraint.
- Added `user_state.progression_epoch` for reset-safe progression idempotency.
- Added the SQL helper functions required by the progression RPCs.
- Applied the Study schema: `study_subjects`, `study_sessions`, and `study_goals`.
- Applied the server-authoritative `save_user_preferences` and `dispatch_stryven_action` RPCs.
- Added the missing `sync_my_leaderboard_entry` and `hide_my_leaderboard_entry` RPCs.
- Corrected date/integer parser escaping. The original helper regexes treated escaped digit classes literally, which caused valid date/number strings to fall back instead of parsing.
- Reworked daily rollover to archive the prior day's task completion/XP/points/workout/full-clear snapshot before clearing daily flags. It also resets workout/schedule completion flags, daily challenges, weekly mission state, and daily study XP without deleting history.
- Made daily challenge assignment deterministic by date so all devices receive the same three challenges.
- Corrected weekly leaderboard XP aggregation to avoid counting today's XP twice and backfilled weekly XP/week key/best streak for existing leaderboard rows.
- Optimized the new Study/progression and leaderboard owner RLS policies to evaluate `auth.uid()` once per query.
- Added a durable local retry queue for progression actions when the cloud request fails transiently. Replays are limited to the original calendar day; permanent server rejections are not queued. Idempotency on the server prevents duplicate rewards if a response was lost.
- Added recovery of locally-created Study subjects into Supabase using their stable `local_id`.

## Data safety

Before applying schema changes, a copy of the following production tables was created in schema `stryven_recovery_backup_20261212`:

| Table | Backed-up rows |
|---|---:|
| user_state | 15 |
| profiles | 27 |
| leaderboard | 15 |
| workout_sessions | 24 |

Post-migration row counts were checked against the backup counts. All four counts matched. The migrations did not delete or rewrite existing account/profile/workout rows. The backup schema is intentionally retained for manual recovery; do not drop it until the owner verifies the app on their devices.

## Verification performed

- Confirmed the Study tables and progression RPCs exist in production.
- Confirmed parser test values: integer `123`, bigint `456789`, date `2026-11-14`.
- Ran a transaction/rollback test for completing a main quest: task flag became true, XP and points increased by the expected amount, and the previous day was archived.
- Repeated the same task in the same transaction: XP stayed at 60 and only one idempotency event was created.
- Ran a transaction/rollback daily reset test: previous day history was archived, today's core flags were cleared, three daily challenges were assigned, and workout/schedule completion flags were cleared.
- Ran a transaction/rollback Study session test: the session was added to the returned state and the Study row/event were created within the test transaction; the transaction was rolled back.
- Ran transaction/rollback checks for preference save and leaderboard sync RPCs.
- GitHub validation on commit `6aec22a`: TypeScript, ESLint, production build, and dependency security audit passed.
- Final GitHub Quality Gate on commit `b9601e2`: dependency security audit, TypeScript, ESLint, and production build all passed.
- Vercel production deployment for commit `b9601e2` reached READY and is aliased to `https://stryven.vercel.app`.
- Vercel runtime error scans (24 hours, then 1 hour after the final deployment) returned no runtime errors.
- Supabase warning scan after policy optimization no longer reports the new Study/progression or leaderboard RLS init-plan warnings.

## Remaining advisories / boundaries

Supabase still reports:
- Leaked-password protection is disabled in Auth settings. This is a project-level Auth setting and was not changed as part of the data-repair migration.
- Existing SECURITY DEFINER RPCs are callable by authenticated users. The progression, preference, and leaderboard RPCs intentionally require authenticated execution; the older community/workout RPCs were not modified because changing their grants without a full feature-level audit could break existing functionality.
- `pg_net` remains installed in the public schema. Moving an existing extension was not necessary for the reported data-loss issue and was not attempted.

## Local-only history caveat

A local fallback snapshot from before this repair may contain progress that never reached Supabase. The new retry queue safely captures future transient failures. Older local snapshots are deliberately not blindly merged into cloud progression because they have no trustworthy server epoch/timestamp and could reintroduce progress after an intentional account reset. The old scoped local snapshot is left untouched when cloud loads successfully. If older missing progress must be recovered, compare that browser's local snapshot with the cloud account and reconcile it explicitly rather than trusting local XP totals.

## Owner verification

After the new production deployment is READY:
1. Open `https://stryven.vercel.app` and hard-refresh once.
2. Complete one test quest and confirm XP changes.
3. Refresh the page and confirm the quest remains complete.
4. Open the same account on a second device and confirm the same state appears.
5. After the next daily rollover, confirm yesterday's entry remains in History/Statistics while today's tasks are reset.

Do not delete `stryven_recovery_backup_20261212` until these checks pass.
