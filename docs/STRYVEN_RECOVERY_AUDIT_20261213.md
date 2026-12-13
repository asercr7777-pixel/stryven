# STRYVEN Recovery Audit — 13 December 2026

## Scope and production target

- Repository: `asercr7777-pixel/stryven`, branch `main`.
- Production URL: https://stryven.vercel.app
- Supabase project: `qpjnxqrkyrfhxvadvhmv`.
- Vercel production deployment after the recovery commits: `READY`, commit `b1e23ce365101608eef23bd7ad8b0085513d7328`.
- The latest checked Vercel runtime-error window reported no errors.

## Code and application repairs

1. **Activated the Aegis workspace shell.** `App.tsx` now renders `AegisShell`; the old `Navigation` + `TopBar` shell was still being rendered before this change even though the replacement shell existed.
2. Preserved the existing route views, onboarding flow, cloud-sync error/retry message, toast notifications, and confetti while switching the shell.
3. Removed the hidden Story Mode workout-completion hook from the active Training flow. Training no longer awards Story missions or dispatches Story workout events after a session.
4. Connected the active Training hook to the tested `shouldPreferCloudWorkoutPlan` conflict-resolution helper so cloud-vs-local plan selection uses the same tested freshness rules.
5. Removed four retired components that had no active application imports: `SixDayWorkout.tsx`, `LandingPreview.tsx`, `Navigation.tsx`, and `TopBar.tsx`. Removed the old sidebar/top-bar CSS block as well.
6. Updated the anti-cheat/source regression test to inspect the active Training hook and Training view instead of the retired `SixDayWorkout` file.

## Supabase recovery and data protection

A row snapshot was created before schema changes in the private, non-API-exposed schema `stryven_pre_study_v3_backup_20261213`. Its row counts match the live tables after the recovery:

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

The snapshot copies row data for recovery; it is not a replacement for Supabase point-in-time recovery and does not duplicate table constraints, indexes, policies, or triggers.

### Study v3

- Added the missing `study_subjects` fields: `description`, `priority`, `target_date`, and `sort_order`.
- Created `study_tasks` and `study_revisions`.
- Enabled owner-only RLS policies on the Study collections.
- Added server-side `updated_at` triggers.
- Added the Study tables to `supabase_realtime`.
- Added the missing `workout_plans.created_at` field.
- Converged `save_user_preferences` so it retains Study preferences and syncs profile cosmetics.

### Leaderboard integrity and privacy

- Added `enforce_leaderboard_integrity` as a BEFORE INSERT/UPDATE trigger.
- The guard clamps progression values, recalculates rank from XP, and prevents private/signed storage URLs or arbitrary custom media from being exposed through public leaderboard fields.
- Existing leaderboard media values were scrubbed: only valid animated-background IDs remain public; other background types/values are reset to the safe default. Signed background-storage avatar URLs were replaced with the default avatar. The pre-change values remain in the snapshot.
- Hardened internal leaderboard SECURITY DEFINER helper search paths and removed four duplicate legacy workout-plan policies. The remaining four workout-plan policies are owner-scoped.

### Database smoke tests

All probes ran inside transactions and were rolled back; no probe rows were retained.

- Authenticated-role INSERT/SELECT/UPDATE checks passed for Study subjects, tasks, and revisions; the `updated_at` trigger updated server timestamps.
- `save_user_preferences` returned a valid JSON object under an authenticated claim.
- A `complete_study_session` dispatch probe wrote a Study session inside the transaction.
- The leaderboard guard sanitized a deliberately invalid media value, clamped negative XP, and recomputed rank.
- A preference update with a valid animated-background ID propagated the expected `background_type` and ID to the leaderboard during the transaction.
- Realtime publication membership, RLS enablement, policy definitions, and the required Study columns were checked directly.

## Verification

- Unit tests: **97 passed, 0 failed**.
- TypeScript: passed.
- ESLint: passed.
- Vite production build: passed.
- GitHub Actions for the cleanup commit: success.
- Vercel production deployment for the cleanup commit: READY.
- Vercel runtime errors in the checked one-hour window: none.

## Secrets review

- No tracked `.env` file was found; only the example environment template is tracked.
- The current tracked repository scan found no private-key block, GitHub token, Stripe secret, or Supabase service-role key value.
- Vercel Production environment metadata showed only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; both are encrypted at rest and reported no security issues. These are public client configuration values, not a service-role credential.
- This was a scan of the current tracked tree and Vercel project variables, not a complete historical Git-object scan or an audit of every external/shared secret store.

## Migration safety warning

**Do not run a blanket `supabase db push` against this project yet.** The remote migration ledger is incomplete relative to the SQL files in the repository. In particular, the older `20261209000000_sync_study_xp_and_convergence.sql` contains an older replacement of `dispatch_stryven_action` and `stryven_build_default_state`; replaying it after the newer live RPCs would risk regressing progression and Study behavior.

The production database was repaired using forward-only migrations that deliberately carried over the missing Study schema, timestamp triggers, preference convergence, and leaderboard guard without replacing the newer live progression RPC. The older migration history still needs a separate, careful reconciliation before automated bulk migration pushes are safe.

## Remaining end-to-end verification

The backend and local sync-queue logic have been tested, but a real two-device session using the same STRYVEN account has not been performed from this environment. That final check should confirm that a Study subject/task/session created on one signed-in device appears on the other, and that Training history and progression remain consistent. The authenticated visual experience should also be checked after a hard refresh on desktop and mobile.
