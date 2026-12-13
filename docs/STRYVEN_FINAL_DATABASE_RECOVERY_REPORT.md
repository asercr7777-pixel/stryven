# STRYVEN — Final Database Recovery & Restoration Report

**Audit date:** 13 December 2026  
**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Audited HEAD at report preparation:** `3fa37e6f3ed6949900978adc9ac4c55a183ad004`  
**Production URL:** https://stryven.vercel.app  
**Supabase project:** `qpjnxqrkyrfhxvadvhmv`

## 1. Production target and deployment — COMPLETED AND VERIFIED

- The repository and production alias are confirmed.
- The latest Vercel Production deployment for the audited branch was **READY**.
- GitHub Actions quality gate for the audited branch: success.
- Vercel runtime-error check over the last 24 hours: no runtime errors reported.

## 2. Backup and data preservation — COMPLETED WITH A DOCUMENTED LIMIT

A private, non-API-exposed schema named `stryven_pre_study_v3_backup_20261213` contains pre-change row copies of the original data tables.

| Table | Current live rows | Snapshot rows |
|---|---:|---:|
| profiles | 28 | 28 |
| user_state | 15 | 15 |
| leaderboard | 15 | 15 |
| workout_sessions | 26 | 26 |
| workout_plans | 5 | 5 |
| study_subjects | 2 | 2 |
| study_goals | 1 | 1 |
| study_sessions | 2 | 2 |

The live counts match the copied snapshot counts. `study_tasks` and `study_revisions` are newly created collections and currently have zero rows; they did not exist at snapshot time.

**Important limit:** the snapshot copies table rows only. It is not a Supabase PITR checkpoint or a full schema backup; constraints, indexes, grants, RLS policies, triggers, and extension configuration are not duplicated. Existing user rows were preserved through the forward migrations and count comparisons. All smoke-test transactions were rolled back.

## 3. Migration history — COMPLETED AND VERIFIED

- Remote Supabase migration ledger: **98 records**.
- Current GitHub repository migration files: **49**.
- Local migration versions absent from remote history: **0**.
- Remote-only historical records: **49**; their original SQL source files are absent from the current repository.

Nine previously missing historical version entries were repaired in the remote history table only, after checking that their schema effects already existed or were safely superseded by later forward migrations. The old SQL scripts were not replayed, because some contain earlier versions of progression/preferences RPCs that could regress the live application.

Recent forward recovery entries cover:
- the pre-change row snapshot;
- Study v3 tables/columns, RLS, Realtime, timestamp triggers, and preference convergence;
- leaderboard media/progression integrity;
- Study/Workout RLS optimization;
- removal of the stale Main Quest count cap;
- collision-safe signup, leaderboard constraints, and weekly index;
- Streak Shield last-active-date continuity;
- locking legacy Syrox/clan RPCs and direct leaderboard write paths.

Do **not** run blind `supabase db push` or `supabase db reset --linked` against production. The current local migration ledger has no pending versions; future changes still require dry-run and manual review.

## 4. Database schema and cloud persistence — COMPLETED AND SMOKE-TESTED

### Study
- `study_subjects` has the v3 fields `description`, `priority`, `target_date`, and `sort_order`.
- `study_tasks` and `study_revisions` exist.
- Owner-scoped RLS policies and server timestamp triggers are installed.
- Study tables are members of `supabase_realtime`.
- The active `useStudy` hook uses subjects, tasks, and revisions with the local/offline queue and reconciliation code.

### Training and progression
- `workout_plans.created_at` exists.
- `workout_sessions` persistence goes through the server-authoritative `dispatch_stryven_action` RPC rather than direct client table mutation.
- Workout-plan sync uses the tested cloud/local freshness helper.
- Progression dispatch remains row-locked and idempotent. The daily awarded XP cap remains 10,000 while Main Quest count is unlimited.
- Streak Shield rollover preserves a qualifying one-day gap, consumes one shield, and advances `lastActiveDate` to yesterday.

### Leaderboard
- Authenticated clients have SELECT only on the leaderboard table; direct INSERT, UPDATE, and DELETE table grants are revoked.
- Owner hide/sync actions remain available through their authenticated SECURITY DEFINER RPCs.
- A BEFORE INSERT/UPDATE integrity trigger clamps progression values, recalculates rank, and prevents unsafe media values from being published.
- Four leaderboard integrity constraints and the weekly leaderboard index exist.

## 5. RPC and RLS verification — COMPLETED AND SMOKE-TESTED

Rollback-only authenticated-role probes verified:
- Study subject/task/revision owner-scoped INSERT/SELECT/UPDATE and server-side `updated_at`;
- `save_user_preferences` execution, Study goals, profile cosmetics, and background preference propagation;
- `complete_study_session` persistence;
- `save_workout_session` persistence;
- `hide_my_leaderboard_entry` and `sync_my_leaderboard_entry`;
- leaderboard media sanitization, XP clamping, and rank recalculation;
- Streak Shield rollover with streak/shield/date assertions.

All probes were rolled back. They establish backend behavior under an authenticated claim, but are not a real user session on two separate devices.

## 6. Code, Auth, and product surface — COMPLETED AND REVIEWED

- `App.tsx` renders the Aegis workspace shell.
- Active routes: Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and Settings.
- Settings has seven separate categories: Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, and Data & Account.
- Authentication uses email/password; no Google OAuth action is present in the active Auth view.
- Main Quests are unlimited in count; Extra Quests/Challenge pages and Evolution are not part of active navigation.
- Hunter Profile shows Study statistics and the 20-rank reward roadmap.
- Four retired UI components were removed after import checks.
- The active Training flow no longer calls hidden Story Mode workout-completion logic.
- The public progression RPC now rejects the retired Story and Challenge actions while forwarding all supported operations to a private internal dispatcher. The internal dispatcher retains row locking and replay protection; a rollback-only probe confirmed retired actions are blocked while valid Training and Study actions still work.

## 7. Design and responsive review — PARTIALLY VERIFIED

The live public Landing and Auth/Create Account screens were opened in Chromium and reviewed at desktop (1280×800) and a narrow mobile viewport (~430px). The Aegis dark hero, responsive navigation, sign-in/create-account composition, signup fields, and primary actions rendered without visible horizontal overflow in the inspected screenshots.

The signed-in Dashboard, Quests, Training, Study, Leaderboard, Profile, and Settings pages were not visually inspected with a real authenticated account.

## 8. Automated verification — COMPLETED AND VERIFIED

- Unit tests: **98 passed, 0 failed**.
- TypeScript typecheck: passed.
- ESLint: passed.
- Vite production build: passed (1,625 modules transformed).
- Final local verification against the audited branch: 98 tests passed, TypeScript passed, ESLint passed, and Vite production build passed.
- Vercel Production deployment for the audited branch: READY.
- GitHub Actions for the latest test-only commit was still running at the final status check; preceding application/security commits passed.

A static import graph found 95 runtime-reachable modules among 109 source modules. The remaining files are tests, the tested entitlement helper reserved for the deferred subscription phase, and the Vite declaration file; no production file was removed based solely on its name.

## 9. Secrets and security advisories — REVIEWED, WITH OPEN CONFIGURATION WARNINGS

- No tracked `.env` file exists; only `.env.example` is tracked.
- Current tracked-tree scanning found no private-key block, GitHub token, Stripe secret, or Supabase service-role key value.
- Vercel Production metadata showed encrypted `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` client variables.
- Seven SECURITY DEFINER functions remain executable by authenticated users: four active application RPCs and three clan RLS helper functions still referenced by policies. They are not executable by `anon`; caller-identity/manager checks were reviewed.
- Supabase Auth Leaked Password Protection remains disabled.
- Supabase reports `pg_net` in the `public` schema. This extension was left untouched pending a dependency review.

The secret scan covers the current tracked tree and Vercel project-variable metadata, not every historical Git object or external secret store.

## 10. Outstanding end-to-end work — NOT FULLY VERIFIED

1. Sign into the same real STRYVEN account on a phone and laptop; create a Study subject/task/session on one device and verify it appears on the other.
2. Verify Training history, leaderboard values, and Hunter Profile progression on the same two-device session.
3. Visually inspect all signed-in pages and all seven Settings categories at desktop and mobile widths.
4. Enable Leaked Password Protection in Supabase Auth when the project owner is ready to apply that Auth-setting change.
5. Review `pg_net` placement with Supabase; do not move it blindly.
6. Preserve the 49 remote-only migration records as a historical provenance gap; do not fabricate SQL files or change already-applied history records.

## Final status

The Aegis design shell is restored, the database/schema recovery and security hardening are installed, no local migrations are pending, and automated checks plus the production deployment are green. Full release certification still requires a real authenticated two-device test and a visual pass over the signed-in modules; neither is claimed complete.
