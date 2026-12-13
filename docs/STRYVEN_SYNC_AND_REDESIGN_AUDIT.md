# STRYVEN — Cross-Device Synchronization, Study V3 & Complete Redesign Audit

## 1. Executive Summary

This audit documents the architectural reconstruction of STRYVEN (`asercr7777-pixel/stryven`, branch `main`) across four pillars:

1. **Deterministic Cross-Device Synchronization:** Replaced fire-and-forget writes and silent error swallowing with per-user offline retry queues, Last-Write-Wins (LWW) conflict resolution, multi-signal reconciliation (focus, visibility, reconnect, Realtime), and honest UI status reporting.
2. **Advanced Study V3 Workspace:** Built an end-to-end study system featuring dual-mode Pomodoro and Stopwatch focus timers, subject management with target dates and detail drawers, filterable task execution, spaced recall revisions (`1d -> 3d -> 7d -> 14d -> 30d`), and truth-only 14-day analytics.
3. **Complete Visual & Structural Reconstruction:** Rebuilt the application shell, typography (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono` with `tabular-nums`), hairline architectural surfaces, and all views across 8 themes (`void`, `nexus`, `eclipse`, `titan`, `forge`, `shogun`, `rogue`, `overdrive`), including a repaired, interactive Landing Page.
4. **Verification & Integrity:** Confirmed all 78+ unit tests, Vite TypeScript production build, ESLint, two-device E2E sync scenarios, unmigrated schema degradation handling, and responsive layouts (`1440x900`, `1366x768`, `768x1024`, `390x844`).

---

## 2. Cross-Device Synchronization Architecture & Root-Cause Fixes

### Root Causes Identified & Resolved
- **Lost Offline / Transient Mutations:** Quest completions, XP mutations, theme/preference updates, workout split edits, and study CRUD previously failed silently when offline or encountering transient RPC/network failures.
  - **Fix (`src/lib/sync.ts`, `src/store/useStore.ts`):** Added a user-scoped persistent retry queue (`stryven-sync-queue-v1:<userId>`) with operation coalescing (`prefs`, `rpc`, `workout_plan`, `study_subject`, `study_task`, `study_revision`, `study_goals`), preventing duplicate RPC replays and cancelling create+delete pairs before network flush.
- **Unmounted Domain Lockout & Stale Header Status:** Retrying sync from `Settings` or on `online` reconnect previously marked `workout` and `study` domains as `syncing` even when their React hooks (`useWorkoutSplit`, `useStudy`) were unmounted, leaving the header stuck in `Syncing…`, and `useStoreSubscription()` was not subscribed to `subscribeSyncSnapshot`.
  - **Fix (`src/store/useStore.ts`):** Subscribed `StoreProvider` to `subscribeSyncSnapshot()`, added queue flushing for `workout_plan`, `study_subject`, `study_task`, and `study_revision` inside `flushQueuedUserOperations()`, and prevented unmounted domains without queued work from remaining stuck in `syncing`.
- **Stale Overwrites Across Devices (Missing LWW & Zombie Deletions):**
  - **Fix (`src/lib/sync.ts`, `src/store/useStore.ts`, `src/hooks/useWorkoutSplit.ts`, `src/hooks/useStudy.ts`):** Implemented `resolveLwwTimestamp()` for preferences (`stryven-sync-pref-meta-v1:<userId>`), workout splits (`workout_plans.updated_at`), and study records. Deleting a Study subject or task queues/executes explicit cloud deletion so deleted entities do not reappear as zombies on secondary devices.
- **Delayed Cross-Device Convergence:**
  - **Fix (`src/store/useStore.ts`, `src/hooks/useWorkoutSplit.ts`, `src/hooks/useStudy.ts`):** Added reconciliation on `window.focus`, `document.visibilitychange`, `window.online`, Supabase Realtime `postgres_changes` subscriptions, and periodic 45s safety reconciliation.
- **Misleading Sync Status Badges:**
  - **Fix (`src/components/shell/SyncStatusBadge.tsx`, `src/components/settings/DataAccountPanel.tsx`):** Surface exact `saved | syncing | offline | pending | error` states. When backend schema/RPCs are missing (`PGRST202` / `PGRST205`), the header explicitly reports `DB Sync` (`[data-sync-status="error"]`) and Settings displays `Migration needed` rather than falsely showing `Synced`.

---

## 3. Advanced Study System V3

- **Core Logic & Pure Helpers (`src/lib/study.ts`, `src/hooks/useStudy.ts`):**
  - **Timer Deck (`src/components/study/StudyTimerDeck.tsx`):** Unified Stopwatch and configurable Pomodoro (`focus` / `break` phases, cycle tracking, fullscreen focus mode, session logging with 5-minute minimum for XP: `3 XP/min`, capped at `180 XP/session` and `600 XP/day`).
  - **Subjects (`src/components/study/StudySubjectsPanel.tsx`, `src/components/study/SubjectDetailDrawer.tsx`):** Color-coded subjects with `description`, `priority`, `targetDate`, `weeklyTargetMinutes`, `sortOrder`, `archived` state, and contextual drawer showing scoped sessions, tasks, and revisions.
  - **Tasks (`src/components/study/StudyTasksPanel.tsx`):** Priority, due date, and minute-estimate tracking with `All | Today | Overdue | Upcoming | Completed` filters and one-click `Move Overdue to Today`.
  - **Spaced Revisions (`src/components/study/StudyRevisionsPanel.tsx`):** Recall queue using `1d -> 3d -> 7d -> 14d -> 30d` intervals with due filtering and verified review timestamps (`reviewCount`, `lastReviewedAt`).
  - **Analytics (`src/components/study/StudyAnalyticsPanel.tsx`, `src/components/study/StudyOverviewTab.tsx`):** 14-day focus time distributions, subject breakdowns, and weekly goal tracking derived strictly from logged study sessions with zero fabricated mastery percentages.

---

## 4. Complete UI Reconstruction & Scope Compliance

- **Design Language (`index.html`, `tailwind.config.js`, `src/index.css`):** Aegis Obsidian hairline dark interface paired with `Outfit` display headings, `Plus Jakarta Sans` UI copy, and `JetBrains Mono` numerical readouts (`tabular-nums`), supporting all 8 selectable themes.
- **Reconstructed Application Surfaces:**
  - **Shell & Navigation (`src/components/shell/TopBar.tsx`, `src/components/shell/Navigation.tsx`, `src/App.tsx`):** Unified top telemetry bar with live sync badge, collapsible desktop rail, and mobile drawer/bottom navigation.
  - **Landing & Auth (`src/views/LandingPage.tsx`, `src/components/landing/LandingPreview.tsx`, `src/data/landing.ts`, `src/views/Auth.tsx`):** Restored full interactive landing showcase with mobile-clean navigation and email/password authentication.
  - **Core Views (`src/views/Dashboard.tsx`, `src/views/Missions.tsx`, `src/components/SixDayWorkout.tsx`, `src/views/Study.tsx`, `src/views/Leaderboard.tsx`, `src/views/Profile.tsx`, `src/views/Settings.tsx`):** Asymmetric command-center layouts, clean 3-column Leaderboard podium free of truncation, Hunter Profile, and 7-category Settings (`Preferences`, `Personalization`, `Appearance`, `Notifications`, `Privacy`, `Accessibility`, `Data & Account`).
- **Scope Exclusions Enforced:** Removed and kept absent: `Evolution`, `Challenges`, `Extra Quests`, Google Sign-In, OneSignal, and `STRYVEN //` header slashes.

---

## 5. Manual Database Migrations Required

> **IMPORTANT:** No DDL statements were executed automatically against any live Supabase database. Apply the following SQL migrations manually in order via the Supabase Dashboard SQL Editor or `supabase db push` against your target project:

1. **`supabase/migrations/20261206000000_study_system_and_leaderboard_convergence.sql`**
   - Ensures baseline study tables (`study_subjects`, `study_goals`, `study_sessions`) and leaderboard synchronization RPCs (`dispatch_stryven_action`, `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`).
2. **`supabase/migrations/20261208000000_study_v3_and_cross_device_sync.sql`**
   - Adds `updated_at` to `public.workout_plans` for LWW sync.
   - Extends `public.study_subjects` with `description`, `priority`, `target_date`, and `sort_order`.
   - Creates `public.study_tasks` and `public.study_revisions` with owner-scoped RLS policies (`select_own_*`, `insert_own_*`, `update_own_*`, `delete_own_*`).
   - Adds core tables (`user_state`, `profiles`, `workout_plans`, `workout_sessions`, `study_subjects`, `study_tasks`, `study_revisions`, `study_goals`, `study_sessions`) to the `supabase_realtime` publication.

---

## 6. Environment Configuration Locations (No Secrets)

- `.env.example` — declares `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- `src/lib/supabase.ts` — initializes the Supabase browser client from `import.meta.env.VITE_SUPABASE_URL` and `import.meta.env.VITE_SUPABASE_ANON_KEY`.
- `vite.config.ts` — Vite server and proxy HMR configuration on port `3000`.

---

## 7. Verification Inventory

- **Unit Tests:** `npx --yes tsx --test src/lib/*.test.ts` (covers `anticheat.test.ts`, `entitlements.test.ts`, `format.test.ts`, `leaderboard.test.ts`, `progression.test.ts`, `quotes.test.ts`, `rankRewards.test.ts`, `streak.test.ts`, `study.test.ts`, `sync.test.ts`, `trainingNavigation.test.ts`).
- **Build & Lint:** Verified cleanly with Vite production build (`npm run build` / `compile_applet`) and ESLint (`npm run lint` / `lint_applet`).
- **Two-Device & Responsive Browser E2E Verification:**
  - Cross-device state convergence tested across desktop (`1440x900`) and mobile (`390x844`) viewports for quest XP, theme switching, 6-day training split edits, Study subject/task/revision creation & deletion (confirming zero zombie recurrence), offline queuing + online flush, and unmigrated DB `PGRST202`/`PGRST205` honest error reporting.
  - Zero horizontal overflow (`scrollWidth <= innerWidth`) and zero application `pageerror`s verified across `1440x900`, `1366x768`, `768x1024`, and `390x844`.
