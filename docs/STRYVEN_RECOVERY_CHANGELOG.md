# STRYVEN Recovery Changelog

**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Target Supabase Project:** `qpjnxqrkyrfhxvadvhmv` (`https://qpjnxqrkyrfhxvadvhmv.supabase.co`)  
**Last Updated:** 2026-12-11

---

## 1. Sync & Resilience Fixes Applied (`2026-12-11`)

These surgical fixes resolve verified client-side state clobbering and silent error-misclassification defects without reverting any prior recovery work:

### `src/lib/sync.ts` & `src/store/useStore.ts`
- Added `hasPendingRpcOps(queue)` and `shouldPreserveLocalProgressionSnapshot(queue, localResetDate, serverResetDate)` pure helpers so optimistic same-day progression survives preference writes and partial reloads until RPC replay finishes, while allowing a newer calendar day (`serverResetDate > localResetDate`) on another device to advance the daily reset cleanly.
- Updated `applyServerStateSlice` and `loadFromCloud` to preserve `SERVER_AUTHORITATIVE_KEYS` whenever `shouldPreserveLocalProgressionSnapshot(...)` holds.
- Added `stripSentPrefKeys`, `consumePrefQueueKeys`, and `hasPendingPrefOps` in `src/lib/sync.ts` and updated `savePreferencesRpcInternal` in `src/store/useStore.ts` so acknowledging a partial patch (such as `{ username }` from `updateProfile`) removes only acknowledged keys not modified mid-flight—preserving un-flushed queued preference keys (`avatar`, `theme`, `mainTasks`, `studyGoals`, etc.) and accurately reporting `'pending'` vs `'saved'`.

### `src/hooks/useStudy.ts`
- Extended `reportStudyStatus` with explicit `offline` and `pending` branches.
- Added `handleStudyMutationError` to classify `{ error }` responses uniformly across all Study Subject, Task, and Revision mutations (`isMissingSchemaError` -> `missingMigration`, `isNetworkSyncError` -> `offline`, otherwise `'error'`).
- Fixed `flushStudyQueue` and `pullStudyCloud` so network, permission, and database query errors record failures and never falsely report `Synced`.

### `src/views/Settings.tsx`, `src/views/Profile.tsx`, & `src/components/onboarding/OnboardingWizard.tsx`
- Updated `commitCodename` (`Settings.tsx`), `handleSaveCodename` (`Profile.tsx`), and `handleSaveIdentity` (`OnboardingWizard.tsx`) to `await updateProfile({ username })` with double-submit guards so duplicate-codename (`23505`) or RPC failures never close edit mode, advance onboarding, or show false-success toasts.
- Hardened `Settings.tsx` `handleClearCache` to await `reg.update().catch(() => undefined)` alongside Cache Storage deletion before reloading.

### `src/lib/progression.ts`, `src/lib/trainingNavigation.ts`, `src/hooks/useWorkoutSplit.ts`, & `src/components/Background.tsx`
- Added `customBgColorStorageKey` and `readScopedCustomBgColor` (`src/lib/progression.ts`) and wired `Settings.tsx` + `Background.tsx` to scope `stryven-custom-bg-color` per `user?.id` with single-owner one-time legacy migration, preventing background color leakage across accounts on the same browser.
- Added `canClaimLegacyWorkoutData` (`src/lib/trainingNavigation.ts`) and updated `loadScopedDays` / `loadScopedHistory` (`src/hooks/useWorkoutSplit.ts`) to persist `stryven-six-day-workout-owner-v1` on first migration so legacy unscoped workout plans/history cannot bleed into subsequent authenticated accounts.

### `src/components/settings/DataAccountPanel.tsx`
- Updated the pending database migration notice range to accurately reflect the full recovery chain (`20261114000000–20261210000000`).

### Unit Tests (`src/lib/*.test.ts`)
- Expanded `src/lib/sync.test.ts` (partial pref-queue consumption & pending pref checks), `src/lib/rankRewards.test.ts` (20-rank roadmap boundary XP & full vault progression), `src/lib/trainingNavigation.test.ts` (legacy workout claim isolation), and `src/lib/progression.test.ts` (scoped custom background color migration & isolation).

---

## 2. Prior Recovery & Convergence Work Preserved Intact

All changes already present in the workspace from previous recovery stages were inspected and preserved without modification or reversion:

- **`supabase/migrations/20261209000000_sync_study_xp_and_convergence.sql`**: Reconciles `complete_study_session` RPC XP awards inside `user_state.state` (`600` daily Study XP cap, `180` session XP cap, `300s` minimum), enforces `study_subjects.target_date`, and synchronizes Study goals (`study_goals` <-> `user_state.state.studyGoals`).
- **`supabase/migrations/20261210000000_recovery_integrity_convergence.sql`**: Hardens `workout_plans` RLS/timestamps/FK (`user_id`, `days`, `created_at`, `updated_at`), restores missing grants (`progression_events`, `workout_plans`, `study_*`), backfills `study_goals` from `user_state`, and preserves `20261209` `save_workout_session` RPC logic (`workoutSessions` state projection + `150 XP` daily first-workout award).
- **`src/lib/backgroundUpload.ts`**: Preserves signed/authenticated Storage bucket handling and safe extension validation (`jpg`, `png`, `webp`, `gif`, `mp4`, `webm`).
- **`src/lib/trainingNavigation.ts`**: Preserves pure 6-day navigation boundary logic, active workout timer persistence (`localStorage` + day selection), and `reconcileWorkoutHistoryFromCloud` queue-aware convergence.
- **`src/lib/study.ts`**: Preserves deterministic Study XP rules, Pomodoro/Stopwatch state snapshots, UUID v4 generation, due-bucket classification, and `reconcileStudyCollectionFromCloud` / `reconcileStudySessionsFromCloud`.
- **`docs/STRYVEN_REMOTE_DATABASE_FORENSIC_REPORT.md`**: Documents the read-only remote schema investigation proving `qpjnxqrkyrfhxvadvhmv` still holds the pre-`20261114` baseline.
- **`docs/STRYVEN_DATABASE_RECOVERY_EXECUTION_PLAN.md`**: Details pre-flight checks, `workout_plans` preservation guard, exact chronological migration order (`20261114000000` through `20261210000000`), rollback strategies, and post-migration verification queries.

---

## 3. Verification Status Summary (`2026-12-11`)

- **Frontend Checks (`npm run typecheck`, `npm run lint`, `npx --yes tsx --test src/lib/*.test.ts`, `npm run build`):** Passed locally after all edits (**89/89** unit tests across **20** suites passing, zero TypeScript or ESLint errors, clean Vite production build).
- **Live Browser Verification (`playwright-cli` on `http://localhost:3000`):** Public Landing Page (interactive Workspace preview tabs, Rank Explorer, FAQ accordion), Auth (`Sign In`, `Create Account`, `Forgot password?`), Reset Password (`/?view=auth&reset=1`), and mobile drawer/layout verified at desktop (`1440x900`) and mobile (`390x844`) with zero horizontal overflow and zero app JS errors.
- **Remote Database Execution (`qpjnxqrkyrfhxvadvhmv`):** **BLOCKED BY MISSING ACCESS** — No backup/PITR access, no `supabase` CLI / `psql` / `pg_dump`, no `DATABASE_URL`, `SUPABASE_ACCESS_TOKEN`, or `SUPABASE_SERVICE_ROLE_KEY`, and no user login credentials (`asercr7777@gmail.com`). Remote PostgREST read-only probes confirm migrations `20261114000000` through `20261210000000` remain unapplied on `qpjnxqrkyrfhxvadvhmv`.
