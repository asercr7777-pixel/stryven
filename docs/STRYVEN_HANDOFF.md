# STRYVEN — Stabilization & Next-Step Handoff

**Repository:** `https://github.com/asercr7777-pixel/stryven.git`  
**Target Branch:** `main`  
**Verified Remote `main` Head Prior to Local Doc Updates:** `2f42a5055e60e7bf0461b0ac3f96d8ca8dd4d277`

---

## 1. Current Verified State

- **GitHub Transfer Status:** All `52` approved modified/added files and all `73` unchanged baseline files are intact on `asercr7777-pixel/stryven` (`main`), and all `48` approved deleted files remain removed. `.github/workflows/quality.yml` is byte-for-byte identical to the original baseline (SHA-1 `0d6bc0394641ae49c7a6865e8e99fe9fbc25031e`). `STRYVEN_FINAL_GITHUB_TRANSFER.zip` has been deleted from the local workspace.
- **Pre-Redesign Blocker Fixes Applied Locally:**
  - Fixed Streak Shield rollover continuity in `src/lib/streak.ts` (`reconcileDailyResetStreak`), `src/store/useStore.ts` (`doDailyReset`), and additive SQL migration `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql`, backed by expanded regression tests in `src/lib/streak.test.ts` and `src/lib/anticheat.test.ts`.
  - Investigated missing `public.workout_plans` and `public.syrox_user_exercises` tables across all repository migrations and prepared a pre-flight inspection + safe non-destructive migration & rollback proposal in `docs/MIGRATION_PROPOSALS.md` (Proposal B).
  - Aligned release version metadata (`package.json`, `package-lock.json`, `Settings.tsx`, `public/sw.js`, `README.md`, `docs/`) to `2.1.1`.
  - Verified `.github/workflows/quality.yml`, existing migrations `20260801094443`–`20261119010000`, and all UI/feature modules remain preserved without starting the redesign.

---

## 2. Repository Maintainer Action Items (Before Major Redesign)

1. **Publish Local Updates & Remove Transfer Archive from GitHub `main`:**
   - Because this container has no `.git` directory or GitHub write credentials, commit and push all local pre-redesign fixes, `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql`, `README.md`, and `docs/*` files from an authenticated clone of `https://github.com/asercr7777-pixel/stryven.git` on `main`.
   - Delete `STRYVEN_FINAL_GITHUB_TRANSFER.zip` from the `main` branch (`git rm STRYVEN_FINAL_GITHUB_TRANSFER.zip`) so release archive artifacts do not remain tracked in Git.
   - Keep `agents/`, `bun.lock`, `dist/`, `node_modules/`, and `.aistudio/` untracked/excluded.
2. **Apply Pending Supabase Migrations in Exact Order (Do NOT run blanket `supabase db push`):**
   - Apply via Supabase SQL Editor or targeted migration workflow:
     1. `supabase/migrations/20261114000000_leaderboard_weekly_and_streak_integrity.sql`
     2. `supabase/migrations/20261114010000_leaderboard_and_state_integrity_hardening.sql`
     3. `supabase/migrations/20261114020000_server_authoritative_user_state_anticheat.sql`
     4. `supabase/migrations/20261119000000_handle_new_user_username_conflict_and_guards.sql`
     5. `supabase/migrations/20261119010000_security_blocker_remediation.sql`
     6. `supabase/migrations/20261203000000_fix_streak_shield_rollover.sql`
   - Verify **Authentication -> Password Security -> Leaked Password Protection** and **URL Configuration** redirect allowlists in Supabase Dashboard.
   - Run live SQL smoke tests verifying `dispatch_stryven_action`, `stryven_perform_daily_rollover`, `save_user_preferences`, `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`, and duplicate-codename signup handling.
3. **Inspect & Apply Training Table Proposal (`docs/MIGRATION_PROPOSALS.md` — Proposal B):**
   - Run the read-only `information_schema` / `pg_policies` / `pg_indexes` inspection queries in Supabase SQL Editor first to confirm whether `public.workout_plans` and `public.syrox_user_exercises` already exist from legacy `syrox`, then apply Proposal B safely without dropping existing data.

---

## 3. Verification Commands for Every Future PR / Redesign Milestone

```bash
npm ci
npm audit --audit-level=high
npm run typecheck
npm run lint
npx --yes tsx --test src/lib/progression.test.ts src/lib/streak.test.ts src/lib/leaderboard.test.ts src/lib/quotes.test.ts src/lib/anticheat.test.ts src/lib/entitlements.test.ts
npm run build
```
