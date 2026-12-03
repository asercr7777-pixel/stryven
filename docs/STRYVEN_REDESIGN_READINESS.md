# STRYVEN — UI, Architecture & Redesign Readiness Review

This document inventories the current UI architecture, design tokens, accessibility support, protected functionality, and technical debt in STRYVEN so the upcoming full-platform redesign can execute safely without breaking progression integrity or existing features.

---

## 1. Current Design System Inventory ("Obsidian Console")

- **Typography (`index.html`, `tailwind.config.js`, `src/index.css`)**:
  - Display: `"Chakra Petch"` (`font-display`)
  - Body / UI: `"Plus Jakarta Sans"` (`font-sans`, default on `html`)
  - Telemetry / Numerals / Eyebrows: `"JetBrains Mono"` (`font-mono` + `.tabular-nums`)
  - Loaded via Google Fonts CDN in `index.html` with system fallbacks.
- **8 Theme Presets (`src/theme.css` + `src/views/Settings.tsx`)**:
  - `void` (default violet/obsidian), `nexus` (cyan/deep space), `eclipse` (amethyst), `titan` (gold/stone), `forge` (ember/graphite), `shogun` (crimson/lacquer), `rogue` (emerald/forest), `overdrive` (electric blue/steel).
  - Controlled via CSS custom properties (`--site-bg`, `--ink-950..100`, `--accent-400..600`, `--frost-400..600`, `--shadow-400..600`, `--gold-400..600`, `--theme-surface`, `--theme-surface-2`, `--theme-line`, `--theme-radius`, `--theme-glow`, `--theme-background-overlay`) bound to `data-theme` on `<html>` and `<body>`.
- **Shared Surface & Control Primitives (`src/index.css`)**:
  - Surfaces: `.sv-surface` (also `.card` alias), `.glass-soft`
  - Buttons: `.btn-primary`, `.btn-ghost`, `.btn-danger` (`min-height: 44px` touch target floor)
  - Inputs & Labels: `.input`, `.eyebrow-label`, `.xp-bar-fill`, `.theme-atmosphere`
- **Accessibility Modes (`src/App.tsx`, `src/index.css`, `src/views/Settings.tsx`)**:
  - `reducedMotion` (`data-reduced-motion="true"` + `@media (prefers-reduced-motion: reduce)`)
  - `highContrast` (`data-high-contrast="true"`)
  - `compactDensity` (`data-compact-density="true"`)
- **Responsive Shell (`src/components/Navigation.tsx`, `src/components/SystemStatusBar.tsx`)**:
  - Desktop (`>= 1024px`): Fixed collapsible left sidebar (`248px` expanded / `76px` collapsed) + sticky top `SystemStatusBar` (`h-14`).
  - Mobile (`< 1024px`): Sticky compact top bar (`h-12`) + fixed 5-slot bottom navigation bar (`Home`, `Quests`, `Training`, `Evolution`, `More` drawer for `Challenges`, `Leaderboard`, `Profile`, `Settings`, and `Sign Out`).

---

## 2. All 11 Application Screens & Module Readiness

| Screen / View | File (`src/...`) | Current Bundle Size | Primary Responsibilities | Redesign Notes |
| --- | --- | --- | --- | --- |
| **Landing Page** | `views/LandingPage.tsx`, `components/LandingPreview.tsx`, `data/landing.ts` | `81.95 KiB` | Public 3-zone header, hero + 2 bundled illustrations, 8-module showcase, 20-rank tier explorer, attributes, interactive `LandingPreview`, 13-question FAQ, final CTA. | Well-structured and accessible; bundled hero/monolith JPEGs (`641 KiB` + `622 KiB`) are heavy and should be optimized (`WebP`/`AVIF` + responsive sizes) during redesign. |
| **Auth** | `views/Auth.tsx`, `lib/auth.tsx` | `20.07 KiB` | Email/password login & signup, password strength bar, optional Google OAuth, forgot-password modal, offline fallback. | Align signup `minLength={6}` with `ResetPassword`'s 8+ complexity rules when Supabase Auth password policy permits. |
| **Reset Password** | `views/ResetPassword.tsx` | `6.55 KiB` | Password recovery handler for `?reset=1` / `?view=reset-password` with `<ToastContainer />` and validation rules. | Clean and focused. |
| **Dashboard** | `views/Dashboard.tsx` | `44.62 KiB` | Command center hero, RankBadge/XpBar, Daily XP Cap meter, 4 KPIs, Rotating Quote, Today's Mission Board (top 5), Training Chamber preview, Recharts `AreaChart` (`7D`/`14D`/`30D`), Attribute Summary, Active Challenges, Latest Logs, Daily Summary. | Pulls in `recharts` (`AreaChart` chunk: `373.70 KiB`!). Redesign should consider lazy-loading chart widgets or SVG lightweight sparklines on Dashboard. |
| **Quests** | `views/Missions.tsx` | `22.44 KiB` | Main Quests (`<= 20`) & Extra Quests (`<= 15`), status filter (`all`/`pending`/`completed`), XP cap `0..200`, edit modal. | `reorderMainTask` exists in `useStore.ts` but has no UI controls; `description`/`category` exist on `MainTask` type without rich UI controls. |
| **Training** | `components/SixDayWorkout.tsx` | `38.65 KiB` | 6-day custom split selector, day rename, Stretching/Main/Plyometric exercises + image upload (compressed to 640px), set/rep logging, rest timer, live workout clock, session history. | Largest component (`1,058` lines). Should be decomposed into subcomponents (`WorkoutTimer`, `RestTimer`, `ExerciseCard`, `ExerciseModal`, `WorkoutHistoryList`) and backed by explicit `workout_plans` DB migration. |
| **Evolution** | `views/Evolution.tsx` | `84.69 KiB` | 4-tab hub: Analytics (4 Recharts charts + Daily Log Inspector & Notes), Attributes (5 tracked + 3 untracked), Skill Tree (`6` branches, `18` nodes), Timeline (28-day calendar + 10-rank preview + chronological log). | Tabbed structure scales well; rank ladder currently slices first 10 of 20 ranks (`RANKS.slice(0, 10)`). |
| **Challenges** | `views/Challenges.tsx` | `19.14 KiB` | Daily Challenges, Weekly Challenges, Boss Challenges (`evaluateRequirement`), Milestone Honors; category filter pills. | Clean separation from backend data (`data/tasks.ts`, `data/challenges.ts`, `data/milestones.ts`). |
| **Leaderboard** | `views/Leaderboard.tsx`, `lib/leaderboard.ts` | `29.87 KiB` | `Global All-Time`, `Weekly`, `Streaks`, Top-3 podium, paginated table/cards (`10`/page), privacy `Hide Me`/`Show Me`, `Sync My Rank`, graceful column fallback. | Good UX and honest empty/offline states. |
| **Profile** | `views/Profile.tsx` | `30.27 KiB` | Banner, portrait upload (`backgroundUpload.ts` -> Supabase `backgrounds` signed URL), RankRewards claiming, Titles/Frames/Auras loadout, attributes, recent records, badges. | Clean dossier; shares attribute tile markup with `Dashboard.tsx` and `Evolution.tsx` (`AttrTile` duplication). |
| **Settings** | `views/Settings.tsx` | `49.13 KiB` | 7 settings tabs: Appearance (8 themes + backdrop tint + Visual Background Engine), Personalization, Account & Cloud Sync, Privacy & Security, Notifications/SFX, Accessibility, App & Data (PWA + Reset). | Monolithic `1,006`-line view; includes `Blur` slider `0..20px` while `Background.tsx` clamps blur to `0..4px`; footer matches aligned release `Version 2.1.1`. |

---

## 3. High-Priority Technical Debt to Address During Redesign

1. **Monolithic Unformatted Store (`src/store/useStore.ts`)**:
   - Currently `200` compressed single-line statements (`64,501` B).
   - Every component calling `useStore()` mounts duplicate `window.setInterval(checkAndReset, 30000)`, `focus`, `beforeunload`, `visibilitychange`, and `leaderboardSyncTimer` `useEffect` hooks (`src/store/useStore.ts:198`). Moving side-effect listeners into a top-level `<StoreLifecycle />` / React Context provider eliminates duplicate timers and listener churn.
   - `updateProfile` (`useStore.ts:51`) redundantly writes cosmetic columns both via `save_user_preferences` RPC and direct `supabase.from('profiles').upsert(...)`.
   - Legacy dead RPG state & actions remain in `AppState` / `useStore.ts` (`dungeons.ts`, `chests.ts`, `battlepass.ts`, `story/` except `ALL_CHAPTERS` used by `SixDayWorkout`, `schedule`, `friends`, `chat`, `openChest`, `spinWheel`, `prestige`, etc.). Even though gated in cloud mode, removing or isolating unused legacy UI/store fields after schema check will sharply reduce complexity.
2. **Chart Bundle Weight (`AreaChart` chunk = `373.70 KiB`)**:
   - `Dashboard.tsx` renders 1 Recharts `AreaChart` and `Evolution.tsx` renders 4 charts, producing the single largest JS chunk (`373.70 KiB`, ~`35%` of total JS). Consider custom SVG charts or on-demand dynamic chart chunks so Dashboard stays fast on mobile.
3. **Oversized View Components (`SixDayWorkout.tsx`, `Settings.tsx`, `Evolution.tsx`, `LandingPage.tsx`, `Dashboard.tsx`)**:
   - Split views into composable domain subcomponents and shared UI primitives (`StatCard`, `ProgressBar`, `TabBar`, `AttrGrid`) rather than repeating local helper components (`AttrTile`, `MiniStat`, `StatCard`) across `Dashboard`, `Evolution`, and `Profile`.
4. **Inconsistent Minor Settings / Metadata Details**:
   - `Background.tsx:26` clamps blur at `4px` while `Settings.tsx:548` lets users drag to `20px`.
   - Version strings across `package.json`, `package-lock.json`, `Settings.tsx`, `public/sw.js`, and `docs/` are now aligned at `2.1.1`; extract a shared build/UI version constant during Phase 1 cleanup.
   - `public/manifest.json` shortcut for Training links to `./?view=training` (which works via `VIEW_ALIASES` in `App.tsx`, though standardizing canonical view IDs `workout` vs `training` is cleaner).
   - `SixDayWorkout.tsx` directly imports `ALL_CHAPTERS` from `data/story` to emit legacy `stryven-story-event` & `completeStoryMission` calls, which fails against server RPC unless the user has workouts matching story chapter gates.
5. **Local Date Key Duplication**:
   - `dateKeyLocal` / `todayKey` / `dateKey` helpers are duplicated across `Dashboard.tsx`, `Evolution.tsx`, `SixDayWorkout.tsx`, and `defaults.ts` instead of uniformly importing `getLocalDateKey` from `src/lib/streak.ts`.

---

## 4. Non-Negotiable Protected Systems Contract During Redesign

Any upcoming UI/UX redesign **must** preserve:
1. **Authentication & Recovery**: `AuthProvider`, Supabase Auth + Google OAuth, `ResetPassword` (`?reset=1` / `?view=reset-password`), offline fallback (`stryven-offline-user` / `discipline-system-v1`).
2. **Server-Authoritative Progression & Anti-Cheat**: `dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`, canonical core task XP caps, `0..200` XP bounds, `10,000` daily XP cap, `30s` minimum workout verification, rollback on server error (`cloudError` + `retryCloudLoad()`).
3. **All 8 Modules & Public Funnel**: Landing (`/`), Auth (`?view=auth`), Dashboard, Quests, Training (`workout`), Evolution, Challenges, Leaderboard, Profile, Settings.
4. **URL & PWA Contracts**: `?view=...` query navigation (`VIEW_ALIASES`), `public/_redirects`, `manifest.json`, `sw.js`, `usePWA` install prompt.
5. **8 Themes & 3 Accessibility Modes**: `void`, `nexus`, `eclipse`, `titan`, `forge`, `shogun`, `rogue`, `overdrive` + `reducedMotion`, `highContrast`, `compactDensity`.

---

## 5. Recommended Phased Redesign Sequence

1. **Pre-Redesign Stabilization (Database & Core Parity)**:
   - Client Streak Shield rollover continuity is fixed (`src/lib/streak.ts` + `src/store/useStore.ts`) with additive SQL migration `20261203000000_fix_streak_shield_rollover.sql` and `STRYVEN_FINAL_GITHUB_TRANSFER.zip` deleted locally. Before Phase 1, apply the 6 pending SQL migrations (`20261114000000`–`20261203000000`), inspect live schema for `workout_plans` / `syrox_user_exercises` per `docs/MIGRATION_PROPOSALS.md` (Proposal B), and remove `STRYVEN_FINAL_GITHUB_TRANSFER.zip` from GitHub `main`.
2. **Phase 1 — Foundation & Architecture Cleanup**:
   - Format/split `src/store/useStore.ts` into `<StoreProvider>` + typed domain action hooks without altering RPC payloads; standardize date/version constants; extract shared UI primitives (`TabGroup`, `MetricCard`, `ProgressBar`, `StatTile`, `SheetModal`).
3. **Phase 2 — Navigation Shell & Theme Token Upgrade**:
   - Refine desktop sidebar, status header, mobile navigation, and Obsidian Console CSS variables while preserving all 8 `data-theme` presets and `data-high-contrast` / `data-reduced-motion` / `data-compact-density` modes.
4. **Phase 3 — Module-by-Module UI Redesign**:
   - Upgrade Landing/Auth (including WebP/AVIF hero assets), Dashboard (lightweight summary visuals + clearer hierarchy), Training (`SixDayWorkout` decomposition), Quests, Evolution, Challenges, Leaderboard, Profile, and Settings.
5. **Phase 4 — Verification Gate**:
   - Re-verify `npm ci`, `npm audit --audit-level=high`, `tsc --noEmit`, `eslint .`, `vite build`, `src/lib/*.test.ts`, and interactive browser QA across mobile (`390px`) and desktop (`1280px+`) viewports.
