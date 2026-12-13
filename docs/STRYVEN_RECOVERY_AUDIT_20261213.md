# STRYVEN Recovery Audit — 13 December 2026

## Scope and production target

- Repository: `asercr7777-pixel/stryven`, branch `main`.
- Production URL: https://stryven.vercel.app
- Supabase project: `qpjnxqrkyrfhxvadvhmv`.
- Latest `main` commit at this audit update: `346558ee64eea583b6b64269ad2dd1d9afb10a78` (final database migration only).
- Latest verified production deployment: commit `3fa37e6f3ed6949900978adc9ac4c55a183ad004`, state `READY`, serving the `stryven.vercel.app` production alias. This commit changes only a source-level regression assertion; no frontend runtime code changed.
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
- A `save_workout_session` dispatch probe wrote a Training session inside the transaction.
- `hide_my_leaderboard_entry` and `sync_my_leaderboard_entry` both passed authenticated rollback-only probes.
- The leaderboard guard sanitized a deliberately invalid media value, clamped negative XP, and recomputed rank.
- A preference update with a valid animated-background ID propagated the expected `background_type` and ID to the leaderboard during the transaction.
- Realtime publication membership, RLS enablement, policy definitions, and the required Study columns were checked directly.

## Verification

- Unit tests: **98 passed, 0 failed**.
- TypeScript: passed.
- ESLint: passed.
- Vite production build: passed (1,625 modules transformed).
- Production dependency audit: `npm audit --omit=dev --audit-level=high` reported 0 vulnerabilities.
- GitHub Actions quality gate: success for the last checked application commit.
- Vercel production deployment for the latest verified application bundle: `READY`; `https://stryven.vercel.app` returned HTTP 200. Subsequent commits in this audit window changed migration files and documentation only, not the frontend bundle.
- Vercel runtime errors in the checked 24-hour window: none.

## Secrets review

- No tracked `.env` file was found; only the example environment template is tracked.
- The current tracked repository scan found no private-key block, GitHub token, Stripe secret, or Supabase service-role key value.
- Vercel Production environment metadata showed only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; both are encrypted at rest and reported no security issues. These are public client configuration values, not a service-role credential.
- This was a scan of the current tracked tree and Vercel project variables, not a complete historical Git-object scan or an audit of every external/shared secret store.

## Final application and security verification — 13 December 2026

- **Aegis shell:** the active authenticated app now renders `AegisShell`, not the retired `Navigation` + `TopBar` pair.
- **Active modules:** Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and Settings. Settings contains the seven separate categories Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, and Data & Account.
- **Authentication:** the current Auth view contains no Google OAuth/sign-in implementation.
- **Study:** the active hook reads and writes subjects, tasks, and revisions through an offline-capable local queue, reconciles cloud records, and listens for the shared Realtime domain event. The app's shared Realtime channel subscribes to `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, `study_sessions`, `workout_plans`, `workout_sessions`, and `user_state`.
- **Hunter Profile:** the view shows Study Focus hours/session/streak statistics and the 20-rank reward roadmap. The rank thresholds and reward identifiers are checked against SQL in the unit suite. Live transactional probes verified eligible E/F/D claims and rejection of duplicate claims; no real user rank data was changed.
- **Training:** removed the old hidden Story Mode completion hook; the active workout-plan path uses the tested cloud/local freshness helper.
- **PWA:** service worker version is `v2.9.3-unlimited-main-quests`; it calls `skipWaiting()`, claims clients on activation, purges older STRYVEN caches, and uses network-first navigation with an offline shell fallback.
- **Leaderboard:** frontend writes now go through the server RPCs only. The unsafe direct-delete fallback for privacy removal was removed, and a regression test now forbids direct insert/update/delete calls to the leaderboard table.
- **Retired feature API actions:** the generic progression RPC retains its original client-facing signature but delegates to a private-ACL internal function. Its wrapper rejects the four obsolete Story/Challenge actions (`complete_story_mission`, `claim_daily_challenge`, `claim_weekly_mission`, `claim_boss_challenge`) while passing supported progression and Study actions to the existing server-authoritative engine. A transactional probe confirmed all four retired actions are rejected and a valid `complete_study_session` still works. Old persisted Story-related state keys were not deleted, to avoid wiping historical user state.
- **Database permissions:** all public tables were checked with RLS enabled. Authenticated users retain SELECT but have no direct INSERT/UPDATE/DELETE grant on `public.leaderboard`. The current app's four required progression/preferences/leaderboard RPCs remain executable. Direct execution of retired Syrox workout RPCs and seven unused clan action RPCs was revoked. Two unused clan leader-check helpers were also closed to direct client execution; the three helpers still required by clan RLS policies remain.
- **Security scan:** Supabase warnings for authenticated SECURITY DEFINER execution dropped from 23 to **7**. The remaining seven are the four active application RPCs plus three clan RLS helpers (`can_manage_clan`, `is_clan_manager`, `is_clan_member`) that are still referenced by live policies. Other warnings remain: Leaked Password Protection is disabled in Auth, and `pg_net` is installed in `public`. Neither was changed blindly.
- **Data preservation:** the final row-count comparison still matches the pre-change backup exactly: profiles 28, user_state 15, leaderboard 15, workout_sessions 26, workout_plans 5, study_subjects 2, study_goals 1, and study_sessions 2.
- **Source cleanup:** the static source import graph found 95 reachable files out of 109 TypeScript/TSX/JS/CSS source files. The only non-test runtime candidate not imported by the application is `src/lib/entitlements.ts`; it is retained because its entitlement rules are unit-tested and are reserved for the separately deferred subscription phase. `src/vite-env.d.ts` is a compiler declaration file, not a runtime module. Four retired UI components were removed earlier.
- **Secrets scan:** no tracked `.env`, private-key block, GitHub token, Stripe secret, or Supabase service-role key value was found in the current tracked tree. This is not a complete historical Git-object or external-secret-store audit.

## Migration history status — verified 13 December 2026

- Supabase reports **98 applied migration records**; the current repository contains **49 migration files**.
- Every one of the 49 local migration version IDs has a matching applied record in the remote ledger: **0 local-only pending migrations**.
- There are **49 remote-only historical migration records** whose original SQL files are absent from the current repository and could not be recovered from the available Git history. They are already recorded as applied in production. Do not invent empty replacement files, delete these records, or mark them reverted just to make the lists look identical.
- Current local migration files are therefore not waiting to be replayed. For future schema changes, review `supabase migration list` and `supabase db push --dry-run` before applying anything. Never run `supabase db reset --linked` against this production project.
- The older Study/leaderboard convergence migrations have matching applied records. The live authoritative RPCs were checked after recovery; Study v3 fields, tables, triggers, RLS, Realtime and preference synchronization are present. Do not replay older function definitions over the current dispatcher.

## Remaining configuration and end-to-end checks

1. **Supabase Auth setting:** enable Leaked Password Protection in the Supabase Auth security settings. The available project/database tools did not expose this Auth dashboard setting, so it is still off.
2. **Legacy extension warning:** review the placement of `pg_net` with Supabase before considering a schema move. It was left untouched to avoid breaking managed extension dependencies.
3. **Public visual check:** the live Landing and Auth/Create Account screens were screenshot-reviewed in Chromium at desktop (1280×800) and narrow mobile (~430px). The Aegis hero, responsive header/menu, Auth split layout, signup fields, and primary actions rendered without visible horizontal overflow in the checked screenshots. Signed-in pages were not visually screenshot-reviewed with a real account.
4. **Real two-device check:** backend transactions, RLS, queue logic, and Realtime wiring were inspected, but a live session using the same account on a phone and laptop was not performed. Confirm that a Study subject/task/session created on one device appears on the other and that Training/progression remain consistent.
5. **Historical migration source archive:** the 49 remote-only versions are applied and not pending, but their original SQL files are absent from Git. Keep this as a historical provenance gap rather than fabricating SQL or changing the production ledger.


## Final follow-up — 13 December 2026

### Additional recovery and least-privilege fixes

- Fixed a Study sync failure mode: non-network server rejections are no longer silently removed from the local queue. The failed operation is retained, its retry count/error are recorded, and the Study sync domain remains visibly in an error state until the operation succeeds or is deliberately resolved.
- Removed unused anonymous (anon) INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER grants from all current tables in the exposed public schema while preserving SELECT access. Verification returned zero current anonymous write grants; every public table still has RLS enabled.
- Hardened the PostgreSQL migration role's default privileges so future public tables it creates do not inherit anonymous write privileges. This was verified directly from pg_default_acl. Supabase-managed supabase_admin default privileges were not changed because the available database connection does not have permission to alter that role's defaults.
- Added both applied SQL migrations to the repository so the local migration directory records the exact changes.

### Latest release evidence

- Latest main commit: ce01e670c462a4b7835edc93faeb7d1f0c45f0dc.
- GitHub Actions quality gate for that commit: **success** — dependency audit, unit/security regression tests, TypeScript, ESLint, and production build all passed.
- Latest Vercel production deployment: **READY**, built from that same commit and assigned to https://stryven.vercel.app.
- Migration ledger: **100 applied records**; repository: **51 migration files**; **0 local-only pending versions** and 49 remote-only historical records whose original SQL is unavailable. Do not invent or delete historical migration records.

### Remaining external/manual release gates

1. A real two-device test with the same signed-in account is still required to certify Study, Training, and progression sync across separate clients. Transactional SQL probes are not a substitute for this.
2. Signed-in visual review of Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and all seven Settings categories on desktop and mobile remains unverified in a real user session.
3. Supabase organization plan is **Free**. Supabase documents leaked-password protection as Pro-plan-and-above, so the auth_leaked_password_protection warning cannot be cleared on the current plan. Signup and reset forms already require at least eight characters, but this is not equivalent to server-side HaveIBeenPwned enforcement.
4. pg_net is installed in public and reports extrelocatable = false; leave it in place rather than attempting an unsafe schema move.
5. Seven authenticated SECURITY DEFINER warnings remain for the four required application RPCs and three clan helpers referenced by live RLS policies. They have fixed search paths and are not executable by anon; do not revoke them blindly.

**Certification status:** production deployment and automated quality gates are green. STRYVEN is not honestly certifiable as 10/10 until the two signed-in manual gates above are completed; the leaked-password protection feature is additionally plan-gated.
