# STRYVEN — Complete Visual Reconstruction, Study System, Rank Rewards & Repository Audit

**Release Candidate Status:** `READY WITH DOCUMENTED LIMITATIONS`  
**Audit Date:** December 6, 2026  
**Stack:** Vite 7 (`v7.3.7`) + React 18 + TypeScript + Tailwind CSS v4 + Supabase (query-based SPA routing)

---

## 1. Executive Summary

STRYVEN has undergone a complete **Aegis Obsidian 2.0** structural and visual reconstruction across public surfaces (`LandingPage`, `Auth`, `ResetPassword`), `OnboardingWizard`, the shell (`Navigation`, `TopBar`), and all seven active authenticated workspaces (`Dashboard`, `Quests`, `Training`, `Study`, `Leaderboard`, `Profile`, `Settings`).

All approved Phase & Feature scope decisions are implemented and verified against automated tests, static analysis, production bundling, and live headless Chromium inspection across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`):

- **Evolution, Challenges & Extra Quests:** Completely removed from routing, navigation, onboarding, dashboard summaries, store actions, and UI surfaces (`grep` sweep across `src`, `public`, and `index.html` returns zero matches). Navigating to `?view=evolution` resolves safely to the active Dashboard / Landing experience.
- **Google Sign-In:** Completely removed from `src/lib/auth.tsx` (`signInWithGoogle` deleted) and `src/views/Auth.tsx` (email + password Login, Create Account, and Forgot Password recovery preserved cleanly).
- **Study System (`?view=study`):** Implemented end-to-end with pure domain logic (`src/lib/study.ts`), persistent workbench timer & hooks (`src/hooks/useStudy.ts`), Subject CRUD + weekly targets (`StudySubjectsPanel`), Daily & Weekly goal tracking (`StudyGoalsPanel`), interactive 14-day analytics (`StudyAnalyticsPanel`), session log (`StudyHistoryList`), Dashboard summary integration, Profile Study metrics integration, and additive Supabase schema/RPC convergence (`supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql`).
- **Hunter Profile & Rank Rewards (`?view=profile`):** Repaired and rebuilt with all **20 ranks** (`E-Rank` through `SYSTEM_OVERLORD`) and all **4 item classes** (`aura`, `weapon`, `shield`, `title`), corrected `SS_SHADOW_DARK` (`'abyss'`) and `ELITE_SLAYER` (`'Dragon Executioner'`) mappings, individual `Claim` and `Claim All Available`, unified Equipment Loadout (`Titles`, `Avatar Frames`, `Rank Auras`, `Weapons`, `Shields`), and live Study mastery metrics.
- **Leaderboard Bug Fixed (`?view=leaderboard`):** Removed nonexistent dropped `device_id` from both `extendedQuery` and `baseQuery` `select(...)` column lists so extended leaderboard queries no longer fail erroneously on `device_id`.

### Documented Limitation (`READY WITH DOCUMENTED LIMITATIONS`)

1. **Remote Supabase Migration Push Required:** Live Playwright verification against the configured remote project (`qpjnxqrkyrfhxvadvhmv.supabase.co`) observed HTTP `404` (`PGRST202`) responses for server-authoritative RPCs (`dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`) and missing relations/columns (`study_subjects`, `study_sessions`, `study_goals`, `leaderboard.weekly_xp`, `leaderboard.best_streak`). Those SQL objects exist in repository migrations (`20261114*`, `20261119*`, `20261203*`, and `20261206000000_study_system_and_leaderboard_convergence.sql`) and have **not** been pushed directly to the live database from this environment (read-only rule on live Supabase). Applying all repository migrations including `20261206000000` resolves all cloud RPC/table 404s and activates full weekly/best-streak leaderboard sync.
2. **Local Vite HMR Console Notice:** `vite.config.ts` sets `hmr: { protocol: 'wss', clientPort: 443 }` when `APP_URL` uses `https://` for proxied previews; direct access on `http://localhost:3000` logs expected `@vite/client` WebSocket connection retries in local dev and does not affect production builds (`dist/`).

---

## 2. Visual Reconstruction & Architecture Verification

### Global Design Tokens & Primitives
- **`src/theme.css` & `src/index.css`:** Unified dark-first Aegis Obsidian 2.0 token system supporting all 8 palettes (`void`, `nexus`, `eclipse`, `titan`, `forge`, `shogun`, `rogue`, `overdrive`), architectural hairline panels (`sv-panel`, `sv-monolith`), `rounded-[4px]` geometry, tabular monospace readouts, and `prefers-reduced-motion` / high-contrast / compact-density accessibility overrides.
- **`src/components/shell/Navigation.tsx` & `src/components/shell/TopBar.tsx`:** Navigation contains strictly 7 authenticated modules (`Dashboard`, `Quests`, `Training`, `Study`, `Leaderboard`, `Hunter Profile`, `Settings`), collapsible desktop rail, mobile bottom bar + overflow sheet, and live XP/streak/clock header. Zero Evolution, Challenges, or Extra Quests links remain.
- **`src/views/LandingPage.tsx`, `src/views/Auth.tsx`, `src/components/onboarding/OnboardingWizard.tsx`:** Editorial Obsidian landing hero featuring generated high-resolution hero visual (`src/assets/stryven_hero_hunter.webp`), split-column authentication with zero Google OAuth buttons, and 3-step onboarding calibration verified in live browser inspection.
- **`vite.config.ts`:** Removed unused `recharts` chunk from `manualChunks` after removing the `recharts` dependency; production bundle builds cleanly with zero source maps.

---

## 3. Study System Verification (`?view=study`)

| Capability | Verification Basis | Outcome |
|---|---|---|
| XP & Anti-Abuse Math | `src/lib/study.test.ts` (4 tests) | `>= 300s` awards `floor(s/60) * 3` XP; `< 300s` awards `0 XP`; per-session cap `180 XP`; daily study cap `600 XP` + global `10,000 XP` cap; `< 60s` blocked from submission |
| Persistent Timer Across Refresh & Tab Suspension | `study.test.ts` + Live Playwright reload check | Selecting `Algorithms Lab`, writing notes `"Binary tree balancing..."`, starting `1.6s`, pausing, and calling `page.reload()` preserved paused elapsed counter, subject binding, notes, and Resume control |
| Short Session Guardrail (`< 60s`) | Live Playwright interaction | Clicking `Finish & Log` under 60s raised toast `"Session too short"` and preserved the active running timer cleanly |
| Subject CRUD (`study_subjects` + local fallback) | `src/hooks/useStudy.ts` + Playwright | Added `"Algorithms Lab"` cleanly with persisted color swatch and weekly quota |
| Daily/Weekly Goals & 14-Day Analytics | `StudyGoalsPanel`, `StudyAnalyticsPanel`, Playwright | Daily/Weekly targets persisted across reload; custom SVG/CSS 14-day focus bar chart and subject breakdown rendered with zero `recharts` bundle bloat |
| Dashboard & Profile Integration | Playwright + `src/views/Dashboard.tsx` / `Profile.tsx` | Live Study Focus telemetry, streak, and weekly progress render on both Dashboard and Hunter Profile |

---

## 4. Training 6-Day Navigation Verification (`?view=workout`)

- **Pure Navigation & Persistence Logic (`src/lib/trainingNavigation.ts` & `trainingNavigation.test.ts`):** 7 tests across 2 suites verify first/last boundaries (`hasPrevious`, `hasNext`), clamping, adjacent stepping, full sequential Day 1↔6 sweep, and local session serialization (`stryven-workout-active-v1`) even when the timer is idle.
- **Live Browser Verification:** Tested in Desktop (`1440×900`) and Tablet (`768×1024`) viewports:
  - `Next workout day` advances sequentially (`Day 1` -> `Day 2` -> `Day 3`), disabled accurately at `Day 6`.
  - Direct day tab click (`Day 5`, `Day 6`, `Day 1`) updates active split, header counter (`Day X of 6`), and exercise sections immediately.
  - `Previous workout day` steps backward cleanly and disables accurately at `Day 1`.
  - Full `page.reload()` on `Day 5` preserved `Day 5` active state.

---

## 5. Hunter Profile & Rank Rewards Verification (`?view=profile`)

- **Complete Catalog Parity (`src/lib/rankRewards.ts` & `rankRewards.test.ts`):**
  - Covers all **20 ranks** (`E` through `SYSTEM_OVERLORD`) and all **4 reward types** (`aura`, `weapon`, `shield`, `title`).
  - Verified exact mappings: `SS_SHADOW_DARK` includes `'abyss'` (`Abyssal Mantle` aura) and `ELITE_SLAYER` includes `'Dragon Executioner'` title.
  - Zero duplicate item IDs across `(type, itemId)`.
- **Live Browser Verification:**
  - Confirmed Rank Rewards Roadmap renders `All 20`, `Claimable`, and `Claimed` filters, displaying `E-Rank` through `System Overlord` and `Dragon Executioner`.
  - Verified `Claim` action on `E-Rank` updates reward status to `Claimed` (`1/20 CLAIMED`), unlocks `Stone Aura` + `Awakened` in Equipment Loadout, and supports one-click Equip/Unequip across loadout categories.
  - Verified `Study Progress & Focus Habits` telemetry block and updated `Verified Metrics` (`Intellect`, `Study Streak`) render cleanly.

---

## 6. Leaderboard & Schema Convergence Verification (`?view=leaderboard`)

- **`src/views/Leaderboard.tsx`:** Removed `device_id` from both `extendedQuery` and `baseQuery` `select(...)` lists while retaining valid columns (`user_id, username, rank, xp, level, streak, weekly_xp, best_streak, avatar, updated_at`).
- **Live Browser Verification:** Verified all 3 tabs (`All-Time XP`, `Weekly Momentum`, `Streak Leaders`) render real synced entries cleanly with zero false `device_id` error messages. On the unmigrated remote Supabase DB, leaderboard gracefully falls back from missing `weekly_xp`/`best_streak` columns and displays accurate notice `"Weekly XP and best-streak columns await database migration; showing all-time and streak records."`
- **SQL Migration Added (`supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql`):**
  - Adds normalized `public.study_subjects`, `public.study_sessions`, and `public.study_goals` tables with RLS policies and non-negative check constraints.
  - Preserves backward compatibility for `dispatch_stryven_action` (`complete_study_session`, `update_study_goals`) with idempotency, server XP cap enforcement, and streak rollover integrity.
  - Ensures `leaderboard.weekly_xp`, `leaderboard.best_streak`, `sync_my_leaderboard_entry`, and `hide_my_leaderboard_entry` permissions/columns converge cleanly.

---

## 7. Security & Anticheat Review

- **All 10 Security & Anticheat Tests Pass (`src/lib/anticheat.test.ts`):**
  - Direct client mutations (`INSERT`/`UPDATE`/`DELETE`) remain revoked on `user_state`, `leaderboard`, and `workout_sessions`.
  - All `SECURITY DEFINER` RPCs pin `SET search_path = ''`.
  - Server-side allowlist in `save_user_preferences`, idempotency keys in `dispatch_stryven_action`, and locked canonical core quest XP (`Main Quests` `xp` inputs disabled via `isCanonicalCoreTask`) remain 100% preserved.
  - Removed Google OAuth leaves standard email/password authentication + password recovery without introducing client secrets or hardcoded credentials.
  - **SQL Check:** Verified `20261206000000_study_system_and_leaderboard_convergence.sql` uses authenticated RLS (`auth.uid() = user_id`), explicit `SET search_path = ''`, and server-side Study XP validation (`duration_seconds >= 60`, `0..180 XP/session`, `600 XP/day` cap).

---

## 8. Build & Automated Quality Checks

| Check | Command | Result |
|---|---|---|
| Unit & Anticheat Tests | `npx --yes tsx --test src/lib/*.test.ts` | **72/72 tests passed across 16 suites** (0 failures) |
| TypeScript Check | `npm run typecheck` (`tsc --noEmit -p tsconfig.app.json`) | **0 errors** |
| ESLint Check | `npm run lint` (`eslint .`) | **0 errors, 0 warnings** |
| Production Build | `npm run build` (`vite build`) | **Succeeded cleanly in 5.25s**; **0 `.map` files** in `dist/` |
| Legacy String Sweep | `grep -rnEi "evolution\|continue with google\|extra quests" src public index.html` | **`CLEAN_REFS`** (0 matches) |

### Production Chunk Sizes (`dist/assets/`)
- Entry JS: `index-CsFrJICS.js` (`220.41 kB` raw / `60.39 kB` gzip)
- React vendor: `react-D7MqDETh.js` (`285.06 kB` raw / `87.18 kB` gzip)
- Supabase vendor: `supabase-h7yBmPD2.js` (`124.52 kB` raw / `34.38 kB` gzip)
- Stylesheet: `index-CM4OOH-c.css` (`100.29 kB` raw / `15.21 kB` gzip)
- Route chunks (`lazy` code-split): `LandingPage` (`93.12 kB`), `Settings` (`70.34 kB`), `Study` (`57.56 kB`), `Profile` (`50.24 kB`), `Dashboard` (`49.43 kB`), `SixDayWorkout` (`47.80 kB`), `Leaderboard` (`29.52 kB`), `Auth` (`22.00 kB`), `Missions` (`19.91 kB`), `ResetPassword` (`10.29 kB`)

---

## 9. Responsive Multi-Viewport Browser QA Summary

Inspected live Chromium renders via Playwright across:
- **Desktop (`1440×900`):** Landing, Auth (Create Account & Login), Onboarding Step 1, Dashboard, Main Quests, Training (Days 1–6 + reload persistence), Study (Workbench + timer persistence across reload + guardrail + Analytics 14-day chart), Leaderboard (all 3 tabs), Hunter Profile (20 rank rewards, Claim, Loadout, Study telemetry), Settings (all 7 categories + 8 themes + Void↔Forge switch), and `?view=evolution` safe fallback. Zero horizontal overflow across every route.
- **Tablet (`768×1024`):** All 7 routes (`dashboard`, `quests`, `workout`, `study`, `leaderboard`, `profile`, `settings`) passed with `scrollWidth <= clientWidth`; 6-day Training Previous/Next/Direct tab boundary navigation verified.
- **Mobile (`390×844`):** Landing, Auth, Dashboard, Quests, Training, Study, Leaderboard, Profile, and all 7 Settings categories (`Appearance`, `Personalization`, `Preferences`, `Notifications`, `Privacy`, `Accessibility`, `Data & Account`) rendered cleanly with `scrollWidth <= clientWidth` (`overflow: false`).

---

## 10. Cleanup & Next Deployment Step

- Temporary `.playwright-cli/` screenshots and logs removed cleanly after verification.
- Unused `recharts` entry removed from `vite.config.ts`.
- **Deployment Action Needed by Owner:** Apply pending Supabase SQL migrations (including `supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql`) against the production Supabase project before deploying the built static `dist/` assets.
