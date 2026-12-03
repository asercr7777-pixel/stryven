# STRYVEN — Complete Repository Audit & Stabilization Report

**Repository:** `https://github.com/asercr7777-pixel/stryven.git` (`main`)  
**Audited GitHub `main` HEAD:** `2f42a5055e60e7bf0461b0ac3f96d8ca8dd4d277` (`2026-12-03T21:17:55Z`, `"chore: initialize STRYVEN project structure"`)  
**Audit Date:** `2026-12-03`  
**Audit Scope:** Full repository transfer comparison, `.github/workflows/quality.yml` integrity, dependency/build/test health, static security & SQL migration inspection, codebase hygiene, and documentation alignment.

---

## 1. GitHub Repository & Transfer Completeness Audit

Remote verification against the public GitHub Git Trees API for `asercr7777-pixel/stryven` (`main` @ `2f42a5055e60e7bf0461b0ac3f96d8ca8dd4d277`) compared against the approved 52-file transfer package (`STRYVEN_FINAL_GITHUB_TRANSFER.zip`, SHA-256 `673b1bcfc9b1679ba6d47b23185ddfe4a87456acb6ff353b439ae1b8b3a98c40`), the `asercr7777-pixel/syrox` baseline (`cf4c10bd281720d66aaf26649c73d8119814362a`), and the local workspace (`/app/applet`):

| Category | Verified Count | Status on `stryven` (`main`) | Notes |
| --- | --- | --- | --- |
| Approved modified/added files | `52 / 52` | Byte-for-byte identical | Includes `README.md`, `docs/COMMERCIAL_READINESS.md`, `package.json`, `package-lock.json`, `index.html`, `public/sw.js`, `vite.config.ts`, 38 `src/` files (including 2 landing JPEGs & 6 `src/lib/*.test.ts` suites), and all 5 post-`cf4c10bd` SQL migrations. |
| Unchanged baseline files | `73 / 73` | Byte-for-byte preserved | Includes `.github/workflows/quality.yml`, `public/manifest.json`, PWA icons, `src/theme.css`, and baseline data/migration files. |
| Approved deleted files (`5` dead `src/` modules + `43` unreferenced `public/` assets) | `48 / 48` | Absent from `main` | No deleted files were reintroduced. |
| `.github/workflows/quality.yml` | `1 / 1` | Unmodified | Git blob SHA-1 `0d6bc0394641ae49c7a6865e8e99fe9fbc25031e` (SHA-256 `aaf7f7615fad7bf41164048f28ec1a4099f011a1b0698ae494ee5fe2d75bf443`) matches across `syrox`, `stryven`, and local workspace. |
| Unexpected repository root file | `1` | Present on GitHub `main`; removed locally | `STRYVEN_FINAL_GITHUB_TRANSFER.zip` (`1,530,134` B) was committed as the 126th blob on `asercr7777-pixel/stryven` `main`. It has been removed from this workspace and should be removed from GitHub `main` via `git rm STRYVEN_FINAL_GITHUB_TRANSFER.zip`. |
| Excluded workspace/container files | `4` groups | Absent from GitHub `main` | `agents/windows/STRYVEN.WindowsAgent.sln` (`2,587` B), `bun.lock` (`73,887` B), `dist/`, `node_modules/`, and `.aistudio/` are absent from `stryven` `main` (and `.gitignore` covers `*.sln`, `bun.lock`, `dist`, `node_modules`, `.aistudio`). |

### Documentation & Local Container Boundary Note
- In this container, `.git` is absent and no Git/GitHub write credentials (`gh`, SSH keys, PATs, or credential helpers) exist. Pre-redesign blocker fixes and documentation updates (`package.json`, `package-lock.json`, `src/lib/streak.ts`, `src/store/useStore.ts`, `src/lib/streak.test.ts`, `src/lib/anticheat.test.ts`, `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql`, `README.md`, and `docs/*`) exist locally and must be committed/pushed to `asercr7777-pixel/stryven` `main` by an authenticated maintainer alongside `git rm STRYVEN_FINAL_GITHUB_TRANSFER.zip`.

---

## 2. Build, Dependency, Security, and Test Health

All automated checks were executed cleanly against the local workspace (matching GitHub `main` prior to adding these audit docs, and re-run after all doc edits):

- `npm ci`: Passed (`0` exit code).
- `npm audit` (and `npm audit --audit-level=high`): `found 0 vulnerabilities` (`cross-spawn@7.1.2`, `ws@8.23.1`, `typescript-eslint@8.74.0`, `minimatch@3.1.5` & `@typescript-eslint/typescript-estree/node_modules/minimatch@11.0.10`).
- `npm run typecheck` (`tsc --noEmit -p tsconfig.app.json`): `0` errors.
- `npm run lint` (`eslint .`): `0` errors, `0` warnings.
- `npm run build` (`vite build` v7.3.7): Built cleanly into `dist/`. Emits a non-fatal Tailwind CSS v4 PostCSS plugin notice (`"A PostCSS plugin did not pass the 'from' option to postcss.parse"`).
- Pure-logic & anti-cheat unit tests (`npx --yes tsx --test src/lib/*.test.ts`): `54/54` passing across all 6 test suites (`anticheat.test.ts`, `entitlements.test.ts`, `leaderboard.test.ts`, `progression.test.ts`, `quotes.test.ts`, `streak.test.ts`).
- Static import & asset integrity check: `279` relative/internal imports in `src/` resolve with `0` missing files; all `10` icons in `public/manifest.json` and all precached paths in `public/sw.js` exist in `public/` or the emitted build.
- Environment variable hygiene: Client references are strictly `import.meta.env.VITE_SUPABASE_URL`, `import.meta.env.VITE_SUPABASE_ANON_KEY`, `import.meta.env.DEV`, and `process.env.DISABLE_HMR` (build-time Vite config only). Zero `service_role` keys or private credentials exist in `src/` or `public/`.

---

## 3. Verification Boundaries (What Is Verified vs. Unverified)

| Layer | What Was Verified | What Could NOT Be Verified in This Container |
| --- | --- | --- |
| **Client TypeScript & Pure Logic** | Full static compilation (`tsc`), ESLint, Vite production bundle, 54 unit tests, XSS/CSS color & media URL sanitizers, quest/XP caps, streak helpers, leaderboard sorting/pagination. | Live browser interaction against a real Supabase project, live OAuth redirect, live file upload into the private `backgrounds` Storage bucket. |
| **Static SQL Migrations (`supabase/migrations/`)** | Static review of all 23 SQL migration files (`20260801094443` through `20261203000000`), verifying RLS policies, `REVOKE`/`GRANT` statements, `SET search_path = ''`, trigger enforcement, and RPC logic. | Live database schema/migration state, Supabase Auth Dashboard settings (Leaked Password Protection, Redirect URLs), or runtime Postgres execution of the 6 pending migrations (`20261114000000`–`20261203000000`). |
| **GitHub Remote (`asercr7777-pixel/stryven`)** | Read-only blob-by-blob comparison of `main` (`2f42a5055e60e7bf0461b0ac3f96d8ca8dd4d277`) via GitHub API. | Pushing local documentation commits or deleting `STRYVEN_FINAL_GITHUB_TRANSFER.zip` from `main` (requires local maintainer auth). |

---

## 4. Ten Historical Known Issues — Evidence-Based Audit Status

1. **`save_user_preferences` XP inflation — FIXED IN REPO SQL**
   - *Evidence:* `20261114020000` & `20261119010000` restrict `save_user_preferences(jsonb, text)` to allowlisted cosmetic/config keys (`username`, `avatar`, `theme`, `mainTasks`, `customTasks`, etc.), lock canonical `mainTasks` points, and clamp non-canonical/custom task rewards to `0..100` (`custom`) / `0..200` (`server clamp`) via `stryven_sanitize_main_tasks` / `stryven_sanitize_custom_tasks`. Pending live DB migration deployment.
2. **`workout_sessions` `DELETE` grant — FIXED IN REPO SQL**
   - *Evidence:* `20261114020000` (lines 70–75) and `20261119010000` (lines 24–30) `REVOKE INSERT, UPDATE, DELETE` on `public.workout_sessions` from `authenticated`, `GRANT SELECT`, and `DROP POLICY IF EXISTS "delete_own_workouts"`. Pending live DB migration deployment.
3. **`reset_my_progression` event deletion behavior — FIXED IN REPO SQL**
   - *Evidence:* `20261119010000` (lines 2044–2069) increments `progression_epoch`, scopes daily idempotency keys under `e<epoch>:`, preserves immutable `progression_events` audit rows, and appends a `'progression_reset'` event. Daily quota checks (`complete_core_task` 1475–1482, `complete_custom_task` 1541–1548) continue counting prior same-day epochs toward `20`/`15`/`600` daily caps to prevent same-day reset farming. Pending live DB migration deployment.
4. **Midnight rollover and timezone edge cases — FIXED IN CLIENT & PENDING ADDITIVE SQL (`20261203000000`)**
   - *Evidence:* `src/lib/streak.ts` uses DST-safe UTC calendar math (`parseCalendarDateUtc` + `diffCalendarDays`), and SQL `stryven_resolve_today` clamps client `p_today_key` to `CURRENT_DATE ± 1`.
   - *Resolution Applied:* Updated `reconcileDailyResetStreak` (`src/lib/streak.ts`) and `doDailyReset` (`src/store/useStore.ts`) so consuming a Streak Shield on a 1-day gap (`diff === 2`) advances `lastActiveDate` to yesterday (`today - 1`) and prevents westward-clock daily resets (`lastDailyResetDate > today`), matching server SQL. Added additive migration `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql` updating `stryven_perform_daily_rollover(jsonb, date)` with identical continuity logic and expanded `src/lib/streak.test.ts` + `src/lib/anticheat.test.ts` regression coverage. Pending live DB deployment.
5. **Reward flag edge cases — PARTIALLY FIXED (MINOR EDGE CASES REMAIN)**
   - *Evidence:* `claimChallenge`, `claimWeeklyMission`, `claimBossChallenge`, `claimMilestone`, and `claimRankReward` return booleans before displaying confirmation toasts (`Missions.tsx`, `Challenges.tsx`, `Profile.tsx`), and `dispatchProgressionAction` (`src/store/useStore.ts:40`) rolls back rejected server actions to verified `user_state`.
   - *Remaining Edge Cases:* (a) Client `doDailyReset` (`useStore.ts:42`) shuffles `dailyChallengeIds` with `Math.random()`, briefly diverging from SQL `ORDER BY random()` until the `daily_reset` RPC response returns; (b) client `completeStoryMission` (`useStore.ts:98`) checks XP equality without enforcing the server's `workoutsCompletedToday >= 1` / `storyChapter` gates (`20261119010000:1763-1770`); (c) SQL `claim_weekly_mission` (`20261119010000:1851-1869`) sums `history` entries over `v_today - 6 .. v_today` without per-date deduplication (unlike `sync_my_leaderboard_entry`, which deduplicates by `date`).
6. **Duplicate-codename signup errors — FIXED IN REPO (PENDING LIVE DB)**
   - *Evidence:* `20261119000000` & `20261119010000` (lines 74–135) resolve colliding `public.profiles(username)` values during signup using a deterministic `NEW.id` suffix, `src/lib/auth.tsx` (lines 160–170) surfaces `assignedUsername`, and `savePreferencesRpcInternal` (`src/store/useStore.ts:35`) catches Postgres `23505` / duplicate codename errors cleanly with rollback.
7. **Public leaderboard profile exposure — FIXED IN REPO (PENDING LIVE DB)**
   - *Evidence:* `20261114000000` revokes `anon` read access; `20261119010000` (lines 32–42, 371–389) scrubs signed `backgrounds` URLs and non-preset `background_value`, adds `hide_my_leaderboard_entry()`, and keeps `public.profiles` strictly owner-only (`auth.uid() = id`).
8. **Helper function grants and `search_path` — FIXED FOR NOV 2026 FUNCTIONS; HISTORICAL GAP REMAINS**
   - *Evidence:* All November 2026 functions in `20261119010000` (lines 440–448, 2085–2094) pin `SET search_path = ''` and `REVOKE ALL` from `PUBLIC`/`anon`.
   - *Historical Gap:* Pre-Nov functions `bump_updated_at()` (`20260805002159`, lacks `SET search_path`), `leave_clan(uuid)` (`20261017172815`, `SET search_path TO 'public', 'auth', 'extensions'`), and older uncaptured database routines (`syrox_*`, `refresh_clan_season_score`) lie outside this repository's migration snapshot.
9. **Missing `workout_plans` migration — INVESTIGATED; COMPATIBLE MIGRATION PROPOSAL PREPARED**
   - *Evidence:* `src/components/SixDayWorkout.tsx` (lines 168, 252) queries and upserts `public.workout_plans` (`user_id`, `days`, `updated_at`), which has **no** migration file in `supabase/migrations/`. Errors are caught without crashing the UI, falling back to `localStorage` (`stryven-six-day-workout-v1`). Pre-flight schema inspection SQL and a safe, non-destructive `CREATE TABLE IF NOT EXISTS` + owner RLS proposal are documented in `docs/MIGRATION_PROPOSALS.md` (Proposal B).
10. **Missing `syrox_user_exercises` migration — INVESTIGATED; COMPATIBLE MIGRATION PROPOSAL PREPARED**
    - *Evidence:* `src/components/SixDayWorkout.tsx` (line 169) performs a read-only lookup on `public.syrox_user_exercises` (`id,name,category`, `.eq('user_id', userId)`) during legacy cloud plan recovery; **no** migration creates this table in `supabase/migrations/`. Legacy `syrox_*` RPC grants in `20261017170655` and `20261023105903` indicate this table may pre-exist in production. A non-destructive `CREATE TABLE IF NOT EXISTS` + read-only owner RLS proposal (following pre-flight inspection) is documented in `docs/MIGRATION_PROPOSALS.md` (Proposal B).

---

## 5. Additional Findings from Audit

- **Documentation Drift Fixed During Audit:**
  - `docs/COMMERCIAL_READINESS.md` previously referenced `asercr7777-pixel/syrox` and `stryven_state_v2`; updated to `asercr7777-pixel/stryven` and the actual `localStorage` key `discipline-system-v1` (`src/store/defaults.ts:6`), plus added clarity on `public.profiles` columns, `workout_plans` / `syrox_user_exercises`, and the streak-shield finding.
  - `README.md` previously described non-existent quest tags/schedules/category filters and omitted Boss Challenges; updated to match the exact 8 modules and `?view=...` query routes in `src/App.tsx`.
- **Unmodified Protected Baseline:** `.github/workflows/quality.yml` was not modified. No SQL migrations were altered or executed. No UI redesign work was started.
