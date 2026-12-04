# STRYVEN — Phase 1: Complete Website Audit

**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Audit Date:** 2026-12-04  
**Scope:** Pre-redesign full codebase, architecture, UX, design system, responsive, and performance audit (strictly read-only inspection; zero application or database edits).

---

## 1. Actual Project Architecture

STRYVEN is a client-rendered **React 18 + TypeScript + Vite 7** Single Page Application styled with **Tailwind CSS v4** (`@tailwindcss/postcss` `^4.3.3` bridged via `@config "../tailwind.config.js"` in `src/index.css`) and backed by **Supabase** (Auth, Postgres tables, Postgres RPCs, and Storage) with a local-storage offline fallback.

### Core Stack & Tooling
- **Runtime Dependencies (`package.json`, `version: "2.1.1"`):**
  - `react` & `react-dom` `^18.3.1`
  - `@supabase/supabase-js` `^2.57.4`
  - `lucide-react` `^0.344.0`
  - `recharts` `^3.10.1`
  - *No routing library* (`react-router-dom` / TanStack Router absent); *no external state manager* (custom singleton observer store); *no animation library* (CSS keyframes only).
- **Build & Code Splitting (`vite.config.ts`):**
  - `target: 'es2020'`, `minify: 'esbuild'`, `sourcemap: false`, `chunkSizeWarningLimit: 700`.
  - Injects trimmed `VITE_SUPABASE_URL` (stripping trailing slashes and `/rest/v1`) and `VITE_SUPABASE_ANON_KEY` via `define`.
  - `manualChunks` defines 3 vendor chunks: `react` (`react`, `react-dom`), `icons` (`lucide-react`), and `supabase` (`@supabase/supabase-js`). **Note:** `recharts` is *not* isolated in `manualChunks`.
  - `src/App.tsx` lazy-loads all 11 views/screens via `React.lazy()` + `<Suspense fallback={<PageLoader />}>`.
- **Entry & Routing Architecture (`src/main.tsx`, `src/App.tsx`, `src/lib/navigation.ts`, `public/_redirects`):**
  - `src/main.tsx` wraps `<App />` behind `<SplashScreen />` (`Root`) unless `?autostart=1` or `sessionStorage['splash-seen'] === 'true'`.
  - `src/App.tsx` manages view state via query parameters (`?view=`, `?mode=`, `?reset=1`) synchronized with `window.history.pushState` / `replaceState` and `popstate`.
  - Auth gating in `AppContent`:
    1. If `loading` -> full-screen `<Loader2 />`.
    2. If `?reset=1` or `?view=reset-password` -> `<ResetPassword />`.
    3. If `!user` -> renders `<Auth />` (when `view=auth|login|signup`, `mode=login|signup`, or a protected `view` deep-link) or `<LandingPage />` (default `/`, `view=home|landing|overview`).
    4. If `user` -> cleans public query params and mounts the Obsidian Console shell (`<Background />`, `<Navigation />`, `<SystemStatusBar />`, `<main>`, `<ToastContainer />`, `<Confetti />`).
- **State & Persistence Architecture (`src/store/useStore.ts`, `src/store/defaults.ts`, `src/store/types.ts`, `src/lib/auth.tsx`):**
  - `src/lib/auth.tsx`: React Context (`AuthProvider`) supporting Supabase email/password, Google OAuth, password recovery, session persistence (`localStorage` vs `sessionStorage` toggle), and an offline/demo user (`stryven-offline-user`) when Supabase env vars are absent.
  - `src/store/useStore.ts`: Monolithic module-level singleton store (`globalState`, `listeners = new Set()`) subscribed via `useReducer` force-renders. Persists locally under `discipline-system-v1` (scoped/reset per authenticated `userId` via `stryven-active-user-v1` so switching accounts does not leak state).
  - **Cloud Sync Model:**
    - Read: `loadFromCloud(userId)` fetches `profiles` row -> falls back / reconciles against `localStorage` -> runs `reconcileDailyResetStreak` -> runs server rollover RPC `stryven_perform_daily_rollover` -> merges remote vs local progression.
    - Mutations: Optimistic local update + atomic Postgres RPC `dispatch_stryven_action` (`toggle_core_task`, `toggle_custom_task`, `add_custom_task`, `update_custom_task`, `delete_custom_task`, `add_main_task`, `update_main_task`, `delete_main_task`, `reorder_main_task`, `save_workout_session`, `claim_daily_challenge`, `claim_weekly_mission`, `claim_boss_challenge`, `claim_milestone`, `claim_rank_reward`, `equip_item`, `unequip_item`, `set_note`, `reset_all`). On server rejection, sets `cloudError` banner (`Retry Sync` in `App.tsx`) and rolls back via cloud reload.
    - Preferences & Cosmetics: `save_user_preferences` RPC + direct `profiles` upsert for visual customization, theme, accessibility, and privacy.
    - Leaderboard Sync: Debounced 4-second sync (`sync_my_leaderboard_entry` / `hide_my_leaderboard_entry`) triggered on XP, streak, username, aura, or privacy changes.
  - **Training Persistence Split (`src/components/SixDayWorkout.tsx`):**
    - The 6-day exercise split lives primarily in `localStorage` (`stryven-six-day-workout-v1` + `stryven-six-day-workout-owner-v1`, `stryven-six-day-workout-date-v1`, `stryven-active-workout-session-v1`, `stryven-workout-history-v1`) with an optional best-effort cloud table sync (`syrox_user_exercises`, ignored gracefully if table does not exist in target DB). Completed sessions emit canonical `save_workout_session` RPCs into `AppState.workoutSessions`.
- **Database Schema & Migrations (`supabase/migrations/`):**
  - 23 SQL migrations total, spanning legacy schema setup (`20261023...`–`20261030...`) through recent hardening and bugfix migrations:
    - `20261114000000_leaderboard_weekly_and_streak_integrity.sql`
    - `20261114010000_leaderboard_and_state_integrity_hardening.sql`
    - `20261114020000_server_authoritative_user_state_anticheat.sql`
    - `20261119000000_handle_new_user_username_conflict_and_guards.sql`
    - `20261119010000_security_blocker_remediation.sql`
    - `20261203000000_fix_streak_shield_rollover.sql`
- **PWA Architecture (`public/manifest.json`, `public/sw.js`, `src/hooks/usePWA.ts`, `src/components/pwa/`):**
  - Custom service worker (`CACHE_VERSION = 'v2.1.1'`) implementing network-first (navigation), cache-first (images), and stale-while-revalidate (same-origin JS/CSS/fonts), registered via `usePWA.ts`.
  - Complete icon matrix in `public/icons/` (`72`–`512px`, maskable `192`/`512`, Apple touch `180px`, `icon.svg`).
- **Tests & CI Pipeline (`.github/workflows/quality.yml`):**
  - 6 pure unit test suites exist under `src/lib/*.test.ts` (`anticheat`, `entitlements`, `leaderboard`, `progression`, `quotes`, `streak` — 1,163 lines total, authored for `node:test`).
  - **Gap:** `package.json` defines `dev`, `build`, `lint`, `preview`, `typecheck`, **with no `test` script**, and `.github/workflows/quality.yml` runs `npm ci`, `npm audit --audit-level=high`, `npm run typecheck`, `npm run lint`, and `npm run build` without invoking `node --test`.

---

## 2. Complete Sitemap

```text
STRYVEN Web Application (/)
├── Pre-Mount Gate
│   └── PWA Splash Overlay (src/components/pwa/SplashScreen.tsx) [bypassed via ?autostart=1 or sessionStorage]
│
├── Public Funnel (Unauthenticated)
│   ├── Landing Page (/, ?view=home|landing|overview)
│   │   ├── Sticky Top Navbar + Mobile Full-Screen Drawer (#how-it-works, #ecosystem, #progression, #faq)
│   │   ├── Section 1: Hero + Hunter Monolith Illustration + Key Metrics
│   │   ├── Section 2: How STRYVEN Works (4-step loop)
│   │   ├── Section 3: Complete Ecosystem (8 Integrated Modules)
│   │   ├── Section 4: Progression System (XP Rules, Streaks, 20-Rank Explorer, Attributes)
│   │   ├── Section 5: Interactive Preview Console (7-tab LandingPreview widget)
│   │   ├── Section 6: Transparency & Principles
│   │   ├── Section 7: Interactive FAQ Accordion (13 questions)
│   │   └── Section 8: Final CTA & Footer
│   │
│   ├── Authentication (?view=auth|login|signup, ?mode=login|signup)
│   │   ├── Sign In Tab (Email + Password + Stay Signed In + Google OAuth)
│   │   ├── Create Account Tab (Codename + Email + Password + Confirm + Strength Meter)
│   │   └── Forgot Password Modal (Email recovery link trigger)
│   │
│   └── Password Recovery Reset (?reset=1, ?view=reset-password)
│       └── New Password + Confirm + Redirect to Dashboard
│
└── Authenticated Obsidian Console Shell (?view=<id>)
    ├── Global Shell Chrome
    │   ├── Background Layer Stack (Custom Video / Image / 8 Presets / Brightness / Blur / Darken / Grid)
    │   ├── Desktop Collapsible Sidebar (248px / 76px) + Mobile Top Bar & 5-Tab Bottom Bar + "More" Drawer
    │   ├── Desktop Sticky SystemStatusBar (Breadcrumb, Live Clock, Profile Chip, Bell/Settings Shortcuts)
    │   ├── Cloud Sync Error Banner (Retry Sync)
    │   └── Global ToastContainer & Unused Confetti Portal
    │
    ├── 1. Dashboard (?view=dashboard)
    │   ├── Hunter Hero + Rank/Level + Quick Actions + XpBar + Daily XP Cap
    │   ├── PWA Install Prompt Banner & Modal (when uninstallable/not installed)
    │   ├── 4 KPI Cards + Daily Rotating Quote
    │   ├── Today's Mission Board (Top 5) + Training Chamber Preview
    │   ├── Daily XP Trajectory AreaChart (7D / 14D / 30D) + Tracked Attributes Summary
    │   └── Active Daily Challenges + Next Boss Trial + Latest Logs + Daily Summary Footer
    │
    ├── 2. Quests (?view=quests, alias: ?view=missions)
    │   ├── Daily Execution & Daily XP Cap Bars + Filter Tabs (All / Pending / Completed)
    │   ├── Main Quests (Core Protocol, <= 20 slots) + Add Form
    │   ├── Extra Quests (Personal Protocol, <= 15 slots) + Add Form
    │   └── Edit Quest Modal (Label + XP 0–200)
    │
    ├── 3. Training (?view=workout, alias: ?view=training)
    │   ├── 6-Day Custom Split Selector + Inline Day Rename + Manual Reset
    │   ├── Live Workout Clock + Rest Timer (30s–180s presets) + Finish & Save Session
    │   ├── 3 Exercise Sections (Stretching / Main Workout / Plyometric) + Inline Set/Rep/Done Logs
    │   ├── Add / Edit Exercise Modal Portal (with 640px Canvas-Compressed Image Upload)
    │   └── Recent Sessions History & Detailed Modal Portal
    │
    ├── 4. Evolution (?view=evolution, aliases: ?view=analytics, ?view=progress)
    │   ├── Top MiniStats (Total XP, Sessions, Timed, Completed Quests)
    │   ├── Tab 1: Analytics (7D/14D/30D 4-Chart Recharts Suite + Daily Log & Note Inspector)
    │   ├── Tab 2: Attributes (5 Tracked + 3 Explicit "Not tracked" Cards)
    │   ├── Tab 3: Skill Tree (6 Branches, 18 Nodes + Sticky Node Inspector)
    │   └── Tab 4: Timeline (28-Day Streak Calendar + First 10 Ranks Ladder + Chronological Log)
    │
    ├── 5. Challenges (?view=challenges)
    │   ├── Category Filter Bar (All / Daily / Weekly / Boss Trials / Milestones)
    │   ├── Daily Challenges (3 active 24h tasks)
    │   ├── Weekly Challenges (2 active 7-day tasks)
    │   ├── Boss Challenges (Multi-requirement unlock trials -> Titles/Frames/Badges)
    │   └── Milestone Honors (Lifetime thresholds)
    │
    ├── 6. Leaderboard (?view=leaderboard, aliases: ?view=ranks, ?view=rankings)
    │   ├── Mode Tabs (Global All-Time / Weekly Rankings / Streak Leaders)
    │   ├── User Standing Card + Hide Me/Show Me Privacy Toggle + Sync My Rank
    │   ├── Top 3 Podium Cards (Page 1)
    │   └── Paginated Standings (10/page: Desktop Table / Mobile Cards) + Schema/Offline Notices
    │
    ├── 7. Hunter Profile (?view=profile)
    │   ├── Banner + Avatar Upload + Name/Title/RankBadge + XpBar
    │   ├── 4 KPI Cards + Claimable Rank Rewards Queue
    │   ├── Earned Loadout (Banner Presets, Titles, Avatar Frames, Rank Auras)
    │   └── Attribute Register + Recent Daily Records + Badges & Account Stats Footer
    │
    └── 8. Settings (?view=settings)
        ├── Tab 1: Appearance (8 Themes + Backdrop Tint + Image/Video/Preset Background Engine + Sliders)
        ├── Tab 2: Personalization (Codename + Avatar Emblem + Name Color + Banner Color)
        ├── Tab 3: Account & Cloud Sync (Email/Status/ID + Sync Now + Export JSON Backup + Reset Dialog)
        ├── Tab 4: Privacy & Security (Public Leaderboard Toggle + Password Reset + Sign Out Confirm)
        ├── Tab 5: Notifications (System Audio/SFX Toggle + 6 Reminder Preference Switches)
        ├── Tab 6: Accessibility (Reduced Motion + High Contrast + Compact Density + Keyboard Focus Note)
        └── Tab 7: App & Data (PWA Install + Version Info + Clear Cache & Update + Local Storage Health)
```

---

## 3. All Discovered Pages and Routes

Routing is handled via query parameters in `src/App.tsx` (no hash routes or path-based routes; `public/_redirects` rewrites `/*` to `/index.html` with `200`).

| URL / Query Pattern | Resolved View / Screen | Aliases Supported | Auth Guard Behavior | Component Entry |
| --- | --- | --- | --- | --- |
| `/` or `?view=home\|landing\|overview` | **Landing Page** | `home`, `landing`, `overview` | Unauthenticated only; authenticated redirects to `dashboard` (or active `view`) via `history.replaceState`. | `src/views/LandingPage.tsx` |
| `?view=auth\|login\|signup` or `?mode=login\|signup` | **Authentication** | `auth`, `login`, `signup` | Unauthenticated only; sets `login` or `signup` tab from `mode`/`view`. Redirects to app once signed in. | `src/views/Auth.tsx` |
| `?reset=1` or `?view=reset-password` | **Password Reset** | `reset-password` | Bypasses standard auth redirect so Supabase recovery session can invoke `supabase.auth.updateUser`. | `src/views/ResetPassword.tsx` |
| `?view=dashboard` *(default when authenticated)* | **Dashboard** | *(default fallback for unknown `?view=`)* | Protected: unauthenticated visitors are gated to `<Auth />`. | `src/views/Dashboard.tsx` |
| `?view=quests` | **Quests** | `missions` | Protected: gates to `<Auth />` if logged out. | `src/views/Missions.tsx` |
| `?view=workout` | **Training** | `training` *(used in `manifest.json` shortcut)* | Protected: gates to `<Auth />` if logged out. | `src/components/SixDayWorkout.tsx` |
| `?view=evolution` | **Evolution** | `analytics`, `progress` | Protected: gates to `<Auth />` if logged out. | `src/views/Evolution.tsx` |
| `?view=challenges` | **Challenges** | None | Protected: gates to `<Auth />` if logged out. | `src/views/Challenges.tsx` |
| `?view=leaderboard` | **Leaderboard** | `ranks`, `rankings` | Protected: gates to `<Auth />` if logged out. | `src/views/Leaderboard.tsx` |
| `?view=profile` | **Hunter Profile** | None | Protected: gates to `<Auth />` if logged out. | `src/views/Profile.tsx` |
| `?view=settings` | **Settings** | None | Protected: gates to `<Auth />` if logged out. | `src/views/Settings.tsx` |
| `?autostart=1` *(modifier)* | Bypass PWA Splash | N/A | Skips initial 400ms `<SplashScreen />` mount delay. | `src/main.tsx` |

**Note on PWA Manifest Mismatch:** `public/manifest.json` defines 4 shortcuts (`dashboard`, `quests`, `training`, `evolution`), using the alias `./?view=training` instead of the canonical ViewId `workout`.

---

## 4. Current Functionality of Every Page

### 4.1 Landing Page (`src/views/LandingPage.tsx`, `src/components/LandingPreview.tsx`, `src/data/landing.ts`)
- Public marketing & product explainer featuring sticky navigation, mobile slide-down menu, two static JPEGs (`stryven_hero_hunter_1794667267929.jpg` and `stryven_evolution_monolith_1794667267470.jpg`), 4-step workflow grid, 8-module ecosystem grid, XP & Streak rules, interactive 20-rank explorer (selects any of the 20 ranks from `RANKS`), 8 attribute breakdown cards, interactive 7-tab `<LandingPreview />` preview panel, 13-item accessible FAQ accordion, and CTA buttons routing to `?view=auth&mode=signup|login`.

### 4.2 Login (`src/views/Auth.tsx`, `mode = 'login'`)
- Email and password validation (`isValidEmail` regex + `password.length >= 6`), show/hide password toggle, **"Stay signed in"** checkbox controlling `localStorage` vs `sessionStorage` auth storage, Google OAuth button (conditionally rendered only if `/auth/v1/settings` returns `external.google === true`), inline error alerts + toast notifications, and link to Password Recovery modal. When Supabase is unconfigured, presents an offline local profile sign-in notice.

### 4.3 Signup (`src/views/Auth.tsx`, `mode = 'signup'`)
- Collects **Hunter Codename** (min 3 chars, trimmed/max 20 chars), **Email**, **Password** (enforces `>= 6` chars with 5-tier strength indicator), and **Confirm Password**. Handles email confirmation notices, duplicate-codename suffix resolution notice (`assignedUsername`), and Google OAuth signup.

### 4.4 Password Recovery (`src/views/Auth.tsx` modal & `src/views/Settings.tsx` Privacy tab)
- `Auth.tsx` opens an inline dialog (`forgotOpen`) prompting for recovery email and calling `resetPassword(forgotEmail)`, displaying confirmation guidance (`?reset=1` redirect target). Disabled with offline warning when Supabase is unconfigured. `Settings.tsx` exposes a one-click `Request Password Reset` button for the authenticated user's email.

### 4.5 Password Reset (`src/views/ResetPassword.tsx`)
- Activated on `?reset=1` or `?view=reset-password`. Renders standalone recovery card with password visibility toggle, matching confirmation check, **minimum 8-character requirement**, `supabase.auth.updateUser({ password })`, status/error alerts, and `Enter STRYVEN` redirect (`window.location.replace('?view=dashboard')`).

### 4.6 Onboarding Flow — **Verified Absent**
- Inspection of `src/App.tsx`, `src/views/Auth.tsx`, `src/store/useStore.ts`, and `src/views/` confirms **there is zero onboarding wizard, tour, goal setup, or split-customization step**. Newly registered or logged-in accounts drop straight into `Dashboard` initialized with `DEFAULT_STATE` (`E-Rank`, `0 XP`, 7 `CORE_TASKS`, 6 empty training days `Day 1`–`Day 6`, and default empty `history`).

### 4.7 Dashboard (`src/views/Dashboard.tsx`)
- Renders greeting + live date, Hero profile block (`UserAvatar`, `RankBadge`, `XpBar`, next-rank progress, `dailyXp / 10,000` meter, 3 quick action buttons), 4 KPI cards (`Total XP`, `Quests`, `Last Training`, `Streak & Best`), rotating daily quote with cycle button, Today's Mission Board (top 5 active quests toggleable directly), Training Chamber preview card (exercise count + `Open Training` button), `Recharts` `AreaChart` (`7D`/`14D`/`30D` daily XP), 6-tile Attribute Summary, Daily Challenges & Next Boss Trial summary, Latest Logs feed (last 5 workouts + saved days), bottom Daily Summary bar with live midnight countdown (`HH:mm:ss`), and conditional `<InstallButton />` prompt.

### 4.8 Quests (`src/views/Missions.tsx`)
- Displays daily completion bar, `dailyXp / 10,000` bar, `All` / `Pending` / `Completed` filter tabs, **Main Quests** (up to 20 slots; one-way daily confirmation via `toggleCoreTask`, custom add form with `0–200 XP` input, edit modal, instant delete button), and **Extra Quests** (up to 15 slots; one-way confirmation via `toggleCustomTask`, add form, edit modal, instant delete button). Canonical default core tasks lock XP editing in the edit modal (`server-locked`).

### 4.9 Training (`src/components/SixDayWorkout.tsx`)
- 6-day selector (`Day 1`–`Day 6`), inline day renaming, live session clock (`startedAt`/`pausedMs`/`isPaused`, auto-capped at `MAX_WORKOUT_SESSION_SECONDS`), selectable rest countdown timer (`30s`–`180s` presets + pause/reset), 3 structured sections per day (`Stretching`, `Main Workout`, `Plyometric`), per-exercise set/rep/completion logging (`completedSets`, `actualReps`, `done`), custom add/edit exercise portal modal with image upload (resized via offscreen `<canvas>` max 640px JPEG/dataURL), day reset button, Finish & Save Session validation (`>= 30s` elapsed for cloud XP eligibility; prevents empty/under-time credit), and scrollable Recent Sessions list with per-exercise breakdown modal.

### 4.10 Evolution (`src/views/Evolution.tsx`)
- 4-stat header (`Total XP`, `Sessions`, `Timed`, `Quests`) + 4-tab view:
  - **Analytics:** `7D`/`14D`/`30D` toggle driving 4 Recharts visuals (Daily XP `AreaChart`, Quests Completed `BarChart`, Training Sessions `BarChart`, Training Duration `LineChart`) + date picker `<input type="date">` inspecting recorded day stats and saving personal daily notes (`setNote`, max 1,000 chars).
  - **Attributes:** 8 cards explicitly distinguishing 5 derived metrics (`Strength`, `Endurance`, `Discipline`, `Consistency`, `Throughput`) from 3 explicitly marked `"Not tracked"` metrics (`Mobility`, `Flexibility`, `Focus / Learning`).
  - **Skill Tree:** 6 branches (`SKILL_BRANCHES`), 18 deterministic nodes (`SKILL_NODES`) evaluated live against `AppState`, plus sticky node detail inspector showing requirement progress bars.
  - **Timeline:** 28-day rolling consistency calendar grid (`Inactive`, `Active`, `Full Clear`), 10-rank preview ladder (`RANKS.slice(0, 10)`), and chronological event stream (`workout`, `honor`, `day` full clears).

### 4.11 Challenges (`src/views/Challenges.tsx`)
- Category filter bar (`All`, `Daily`, `Weekly`, `Boss Trials`, `Milestones`) covering: 3 rotating Daily Challenges (`60–150 XP`), 2 Weekly Challenges, multi-requirement Boss Challenges showing sub-requirement progress bars and unlock previews (Titles/Frames/Badges), and Milestone Honors across lifetime quests, streak, workouts, and XP thresholds.

### 4.12 Leaderboard (`src/views/Leaderboard.tsx`, `src/lib/leaderboard.ts`)
- 3 ranking tabs (`Global All-Time`, `Weekly Rankings`, `Streak Leaders`), Your Standing summary card with `PUBLIC`/`HIDDEN` pill, instant `Hide Me` / `Show Me` privacy toggle (`hide_my_leaderboard_entry`), `Refresh` & `Sync My Rank` actions, Top 3 Podium (Page 1), responsive standings view (Desktop HTML `<table>` / Mobile stacked cards, `10` rows per page with pagination), graceful offline-mode card (zero synthetic bots), and progressive fallback notices if cloud DB columns (`weekly_xp`, `best_streak`) lag schema migrations.

### 4.13 Hunter Profile (`src/views/Profile.tsx`)
- Banner header + oversized portrait (`UserAvatar`) with direct portrait upload (`uploadBackground` -> Supabase signed URL or FileReader dataURL), `RankBadge` + `XpBar`, 4 KPI cards, Claimable Rank Rewards section, Profile Customization section (8 banner color swatches + Equip/Clear selectors for unlocked Titles, Avatar Frames, and Rank Auras), Attribute Register, Recent Daily Records (top 6), Earned Badges & Honors (top 8), and Member Since / Full-Clear / Rank footer.

### 4.14 Settings (`src/views/Settings.tsx`)
- 7-section sidebar/tab layout (`Appearance`, `Personalization`, `Account`, `Privacy`, `Notifications`, `Accessibility`, `App & Data`):
  - **Appearance:** 8 site theme cards (`void` through `overdrive`), 8 background tint presets (`localStorage['stryven-custom-bg-color']`), Visual Background Engine (image max 10MB, video max 50MB, 8 CSS gradient `BACKGROUNDS`, Brightness `20–150%`, Blur `0–20px`, Dark Overlay `0–90%`).
  - **Personalization:** Codename editor (`3–20` chars, uniqueness validation), 20 emoji Avatar Emblems, Name Color swatches, Banner Color swatches.
  - **Account:** Email/ID/Cloud status summary, manual `Sync Now`, JSON state export (`stryven-backup-<date>.json`), Reset Progress confirmation modal (`ConfirmModal`).
  - **Privacy:** Public Leaderboard Sync switch, Password Reset trigger, Sign Out confirmation modal (`ConfirmModal`).
  - **Notifications:** System Audio & SFX toggle + 6 reminder boolean switches (`workout`, `tasks`, `water`, `reading`, `sleep`, `prayer`).
  - **Accessibility:** `Reduced Motion`, `High Contrast`, `Compact Density` switches.
  - **App & Data:** PWA `<InstallButton />`, static `Version 2.1.1` readout, Service Worker cache clear & reload, local storage key health check (`3` active keys).

---

## 5. Design Problems and UX Weaknesses

1. **Zero Onboarding / Cold-Start Friction:** New signups immediately face a dense 10-card Dashboard with 7 default quests and 6 unconfigured `"Day 1"`–`"Day 6"` workout tabs without any guided setup for training split names, preferred theme, reminder cadence, or core quest selection.
2. **Unsafe Instant Quest Deletion (`src/views/Missions.tsx:261, 375`):** Clicking the trash icon on any Main Quest or Extra Quest **immediately deletes it without a confirmation dialog**, even though `<ConfirmModal />` exists in `src/components/ui/Modal.tsx` and is used in `Settings.tsx`.
3. **Missing Quest Management Controls (`src/views/Missions.tsx`):** `useStore.ts` implements `reorderMainTask`, and `MainTask` defines `category` (`body|mind|spirit|work`) and `description`, yet `Missions.tsx` exposes **no reorder controls** and **no category/description editor** (newly added main quests hardcode `emoji: '◆'` and `category: 'work'`; extra quests force hardcoded `✦`).
4. **Heavy Dashboard Information Repetition (`src/views/Dashboard.tsx`):** Core figures (XP, Rank, Streak, Quest count) appear simultaneously in `Navigation`, `SystemStatusBar`, the Hero card, 4 KPI cards, Mission Board/Training headers, Attribute Summary, and the bottom `Daily Summary` footer—creating visual clutter and excessive scrolling without progressive disclosure.
5. **Duplicate Headline Copy on Landing Cards (`src/views/LandingPage.tsx:380-383`):** Every card in `ECOSYSTEM_MODULES` renders `{mod.headline}` twice back-to-back: once as a muted mono label in the header row (line 380) and immediately below as the `<h3>` card heading (line 383).
6. **Landing Preview Omission (`src/components/LandingPreview.tsx:22-32`):** The section heading reads *"Complete Ecosystem · Eight Integrated Pages"*, while `<LandingPreview />` only exposes **7 tabs** (omitting **Settings**).
7. **Settings Blur Slider Illusion (`src/views/Settings.tsx:548` vs `src/components/Background.tsx:26`):** `Settings.tsx` lets users drag the background blur slider from `0px` to `20px`, while `Background.tsx` silently clamps `backgroundBlur` to `Math.min(Math.max(state.backgroundBlur, 0), 4)` (`4px` max).
8. **Non-Functional Reminder Switches (`src/views/Settings.tsx:796-830`):** Under `Notifications`, users can toggle 6 switches (`Workout`, `Daily Quest`, `Hydration`, `Reading`, `Rest & Sleep`, `Spiritual Practice`), **but nothing schedules browser notifications, Web Push, or in-app reminder toasts**; only the passive bell dot in `SystemStatusBar.tsx:78` changes color.
9. **Truncated Rank Ladder in Evolution (`src/views/Evolution.tsx:710`):** `Hunter Rank Ladder` slices `RANKS.slice(0, 10)`, showing only 10 of the 20 ranks that STRYVEN advertises on Landing and awards on Profile.
10. **Skill Tree Lacks Spatial Graph Readability (`src/views/Evolution.tsx:512-566`):** The "Skill Tree" renders as two columns of flat vertical cards with no visual node connectors, prerequisite lines, or progression flow indicators.
11. **Password Minimum Discrepancy (`src/views/Auth.tsx:58` vs `src/views/ResetPassword.tsx:13`):** Account signup permits passwords of **6+ characters**, whereas `ResetPassword.tsx` requires **8+ characters**, creating inconsistent security expectations and potential failure if Supabase enforces 8 characters server-side.
12. **Profile & Settings Duplication (`src/views/Profile.tsx` vs `src/views/Settings.tsx`):** `BANNER_PRESETS` is duplicated identically in both views; meanwhile, `Profile.tsx` lets users upload a custom portrait and switch banner presets, **but forces users to leave Profile and open Settings** to edit their Hunter codename, choose an emoji emblem, or change their name color. Additionally, `Profile.tsx:108` uploads user avatars through `uploadBackground()` into the `backgrounds` storage bucket.
13. **Splash Screen Theme/Motion Blindness (`src/components/pwa/SplashScreen.tsx`):** Blocks mount for ~400ms on first tab load with hardcoded Void colors (`#070a12`, `#a78bfa`, `#5cecff`), ignoring the user's selected `data-theme` and `reducedMotion` preference.
14. **Visual Tone Mix of Emojis & Precision Icons:** Monochrome Lucide vector icons sit directly beside Unicode emojis (`⚔️`, `🛡️`, `✦`, `◆`, badge/rank emojis) across `Navigation`, `Missions`, `Profile`, and `Dashboard`, diluting the "Obsidian Console" visual identity.

---

## 6. Existing Components and Design System

### 6.1 Theme & Color Tokens (`src/theme.css`, `tailwind.config.js`)
- **8 Registered Themes (`SiteTheme`):** `void` (default violet), `nexus` (cyan), `eclipse` (purple/pink), `titan` (gold/stone), `forge` (orange/charcoal), `shogun` (crimson/lacquer), `rogue` (emerald/forest), `overdrive` (electric blue).
- **Critical Partial-Override Token Bug (`src/theme.css`):**
  - `:root, [data-theme='void']` (lines 1–32) defines **all** variables (`--site-bg`, `--ink-950..100`, `--accent-400..600`, `--frost-400..600`, `--shadow-400..600`, `--gold-400..600`, `--theme-surface`, `--theme-surface-2`, `--theme-line`, `--theme-radius`, `--theme-glow`, `--theme-background-overlay`).
  - **The other 7 themes only override `--site-bg`, `--ink-950..800`, `--accent-400..600`, `--theme-surface*`, `--theme-line`, `--theme-glow`, and `--theme-background-overlay`.** They never override `--ink-700..100`, `--frost-400..600`, `--shadow-400..600`, or `--gold-400..600`, leaving cool slate/cyan/violet `void` defaults leaking onto warm themes like `titan`, `forge`, and `shogun`.
- **Confusing Semantic Token Naming (`tailwind.config.js:24-45`):**
  - `ember` (`400/500/600`) binds to `var(--accent-*)`, so `text-ember-400` renders violet in `void`, cyan in `nexus`, and green in `rogue`.
  - `emerald2` (`#34d399`/`#10b981`/`#059669`) is defined in `tailwind.config.js:45` alongside `danger`, yet views mostly use Tailwind's default `emerald-*` classes.
  - Hardcoded dark hex values also bypass theme tokens in `SplashScreen.tsx` (`#070a12`, `#a78bfa`), `Evolution.tsx` (Recharts tooltip `#0d111a` and `<input type="date" style={{ colorScheme: 'dark' }}>`), `Dashboard.tsx` (Recharts `#0d111a`, `#94a3b8`), and `RankBadge.tsx` / `ranks.ts`.

### 6.2 Typography (`index.html`, `tailwind.config.js`, `src/index.css`)
- **Families:** `Chakra Petch` (`font-display`, weights 600–700), `Plus Jakarta Sans` (`font-sans`, 400–800), `JetBrains Mono` (`font-mono`, 400–700).
- **Small Text Proliferation:** Static grep finds **50 occurrences** of `text-[9px]`, `text-[10px]`, and `text-[11px]` across views/components, plus `.eyebrow-label` fixed at `text-[11px]` (`src/index.css:191`). Mobile calendar cells drop down to `9px` (`Evolution.tsx:667`).

### 6.3 Surfaces, Buttons, Inputs & Backgrounds (`src/index.css`, `src/components/Background.tsx`)
- **Surfaces:** `.sv-surface` / `.card` (linear gradient + `1px` `--theme-line / 0.14` + `14px` radius + drop shadow) and `.glass-soft` (`--theme-surface-2 / 0.72` + `10px` radius).
- **Buttons:** `.btn-primary`, `.btn-ghost`, `.btn-danger` enforce `min-height: 44px`, `rounded-xl`, `px-4 py-2.5`. However, dozens of inline tab/action buttons override this with `!min-h-[38px]` or `!min-h-[40px]`.
- **Inputs:** `.input` (`min-height: 44px`, `--ink-950 / 0.9`, focus ring using `--accent-500 / 0.18`).
- **Background Engine (`Background.tsx`):** Stacks up to 4 `fixed inset-0` layers (`--site-bg` at `z:-1`, media/preset/custom-color at `z:0`, `--theme-background-overlay` at `z:2`, darken scrim at `z:3`), or `.theme-atmosphere` (48px CSS grid + gradient mask at `z:1`) when no custom background is active.

### 6.4 Shared UI Primitives (`src/components/ui/`) & Component Fragmentation
- **Existing Primitives (9 files):** `PageHeader.tsx`, `EmptyState.tsx`, `ErrorBoundary.tsx`, `Modal.tsx` (`Modal` + `ConfirmModal`), `RankBadge.tsx`, `UserAvatar.tsx`, `XpBar.tsx`, `Toast.tsx`, `Confetti.tsx`.
- **Dead Code (`Confetti.tsx`):** `Confetti` is mounted in `App.tsx:246`, `@keyframes confettiBurst` sits in `index.css:231`, and `triggerConfetti` is explicitly imported/declared, **but `triggerConfetti()` has 0 callers across the entire `src/` tree**.
- **Duplicate Local Micro-Components:** `StatCard` / `MiniStat` / `AttrTile` / `AttrCard` / `PreviewStat` / `SliderBox` are re-declared locally inside `Dashboard.tsx`, `Evolution.tsx`, `Profile.tsx`, `Settings.tsx`, and `LandingPreview.tsx` instead of unified shared UI components.
- **Helper Duplication:** Local `dateKey` / `dateKeyLocal` helpers are re-implemented in `Dashboard.tsx`, `Evolution.tsx`, `SixDayWorkout.tsx`, and `defaults.ts` instead of using `src/lib/streak.ts`'s `getLocalDateKey()`. `formatDuration` is duplicated separately across `Dashboard.tsx`, `Evolution.tsx`, `Profile.tsx`, and `SixDayWorkout.tsx`.
- **Bespoke Modal Fragmentation (No Focus Trapping Anywhere):**
  - `Modal.tsx` (`z-[1000]`) locks body scroll and binds `Escape`, **but only `Settings.tsx` imports it**, and it lacks keyboard focus trapping (`Tab`/`Shift+Tab` stays loose on background DOM) and focus restoration on close.
  - Hand-rolled `fixed inset-0` dialogs/drawers bypass `Modal.tsx` in **5 other files** with conflicting z-indices and missing scroll-lock/focus-trap:
    - `Missions.tsx:425` (`z-50`)
    - `Auth.tsx:431` (`z-50`)
    - `Navigation.tsx:192` (`z-50` drawer)
    - `LandingPage.tsx:148` (`z-50` drawer)
    - `InstallButton.tsx:104, 166` (`z-[10000]`, toast `z-[100001]`)
    - `SixDayWorkout.tsx:608, 700+` (two `createPortal` modals at `z-[99999]`)

### 6.5 Navigation, Charts & Accessibility
- **Navigation (`Navigation.tsx`, `SystemStatusBar.tsx`):** Desktop uses a `248px`/`76px` left sidebar + `h-14` top header (`SystemStatusBar`); mobile uses an `h-12` sticky header + `h-16` 5-slot bottom bar (`Home`, `Quests`, `Training`, `Evolution`, `More` slide-up sheet).
- **Charts (`Dashboard.tsx`, `Evolution.tsx`):** Recharts v3 (`AreaChart`, `BarChart`, `LineChart`) inside `<ResponsiveContainer>`; custom CSS tooltip styles hardcoded to `#0d111a`.
- **Accessibility Support (`src/App.tsx:145-162`, `src/index.css:48-95`):**
  - Global `:focus-visible` outline (`2px solid rgb(var(--frost-400))`).
  - `data-reduced-motion="true"` + `@media (prefers-reduced-motion: reduce)` flattening animations/transitions to `0.01ms`.
  - `data-high-contrast="true"` forcing `#0b0f18` card surface, `0.32` border opacity, and lighter `#cbd5e1` muted text.
  - `data-compact-density="true"` shrinking card padding (`0.875rem`) and main vertical padding.
  - **Gap:** `Settings.tsx` tablist, `LandingPreview.tsx` tablist, and `Missions.tsx` filter tabs lack arrow-key roving focus, and none of the modals/drawers restore or trap keyboard focus.

---

## 7. Responsive Design Assessment

- **Breakpoints Used:** Tailwind mobile-first (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`). Major shell transitions occur strictly at `lg` (`1024px`).
- **Desktop (`>= 1024px`):** Fixed left sidebar (`lg:pl-[248px]` expanded / `lg:pl-[76px]` collapsed) paired with `max-w-[1440px]` centered main content and sticky `SystemStatusBar`. Cleanly proportioned with comfortable card grids (`12`-column bento on `Dashboard` and `LandingPage`).
- **Tablet (`640px–1023px`):** Switches to mobile top/bottom chrome while keeping 2-column grids (`md:grid-cols-2`, `md:grid-cols-3`). Leaderboard keeps desktop `<table>` starting at `md` (`768px`), which can feel tight when showing 7 columns (`Rank`, `Hunter`, `Tier`, `Level`, `Streak`, `Best`, `Metric`) in the `768px–900px` window.
- **Mobile (`< 640px` / `390px` viewport):**
  - Global overflow guards (`overflow-x: hidden`, `max-width: 100vw`, `min-width: 0` on controls) prevent major horizontal blowout.
  - Bottom tab bar (`h-16`) paired with `pb-24` on `<main>` clears content above fixed nav, **however** `Navigation.tsx:255` does *not* add `env(safe-area-inset-bottom)` padding to the fixed bottom bar or offset `ToastContainer` above it (`App` mounts `<ToastContainer />`), risking overlap with the iOS Home Indicator.
  - **Touch Target Gaps:** While base `.btn-*` and `.input` use `min-height: 44px`, compact controls drop below `44px` (`!min-h-[38px]` in `Missions` filter & `SystemStatusBar`, `!min-h-[40px]` in `Leaderboard` pagination/actions, `h-7 w-7` (`28px`) banner color swatches in `Profile.tsx:288`, `h-7` (`28px`) preview blocks, and `w-10 h-10` (`40px`) edit/delete icon buttons).
  - **Dense Mobile Controls:** `Evolution` 7-column 28-day calendar compresses `weekday` (`9px`) + day number + dot cleanly across 7 columns (`gap-1.5`), though small text hurts legibility. `SixDayWorkout` exercise rows have multiple stacked set/rep inputs, timer buttons, and thumbnails that wrap tightly at `360px–390px`.
  - **iOS Zoom Prevention:** `src/index.css:243-247` forces `font-size: 16px` on `input, select, textarea` under `-webkit-touch-callout: none` to block Safari auto-zoom.

---

## 8. Performance Assessment

1. **Unchunked `Recharts` Bundle Weight (~374 KiB):** `vite.config.ts` splits `react`, `icons`, and `supabase`, **but not `recharts`**. As documented in `docs/STRYVEN_REDESIGN_READINESS.md`, loading `Dashboard.tsx` immediately pulls the heavy `AreaChart` / `recharts` bundle (`~373.70 KiB`) right after login even before visiting `Evolution`.
2. **Oversized Unoptimized Landing JPEGs (1.26 MB):** `src/assets/images/` bundles two raw JPEGs imported directly into `LandingPage.tsx` (`642 KB` + `623 KB` = **`1.26 MB`** of initial unauthenticated hero/showcase media) with no WebP/AVIF conversion or responsive `<picture>` / `srcset` sizing.
3. **Store Hook Multiplies Side Effects & Timers (`src/store/useStore.ts:198`):**
   - Because `useStore()` is a custom hook (not a root Context provider), **every mounted component calling `useStore()`** (`AppContent`, `Background`, `Navigation`, `SystemStatusBar`, plus the active view = 5+ concurrent callers) attaches its **own**:
     - `30,000ms` `window.setInterval(checkAndReset, 30000)` + `focus` listener
     - `beforeunload` + `visibilitychange` `flushSave` listeners
     - `4,000ms` `leaderboardSyncTimer` `useEffect` (writing to module `leaderboardSyncTimer` while each hook clears/resets it)
   - Furthermore, `useStore.ts` is compressed into 200 ultra-long single lines (`64.7 KB`), making code review, tree-shaking, and debugging brittle.
4. **High-Frequency Unnecessary Clocks (`SystemStatusBar.tsx:17`, `Dashboard.tsx:64`):**
   - `SystemStatusBar.tsx` runs a **1-second `setInterval`** updating `now` state **60 times per minute** even though it only renders `HH:mm` (no seconds).
   - `Dashboard.tsx` runs a separate **1-second `setInterval`** re-rendering the entire 689-line Dashboard component every second solely to update the bottom `HH:mm:ss` midnight reset timer.
5. **Legacy Dead RPG Data Imported Into Core Bundle:**
   - `src/store/useStore.ts` imports `src/data/battlepass.ts`, `src/data/chests.ts`, `src/data/dungeons.ts`, `src/data/rewards.ts`, and `src/data/story/*` (`144`+ KB of dead RPG definitions + `AppState` fields like `chat`, `friends`, `schedule`, `chestInventory`, `petId`, `battlePass*`) into the main runtime graph even though those systems are disabled in the Obsidian Console UI.
   - `SixDayWorkout.tsx` directly imports `ALL_CHAPTERS` from `src/data/story` to push legacy `stryven-story-workout-events-v1` payloads.
   - `src/lib/entitlements.ts` (182 lines) is unused anywhere outside its unit test.
6. **Monolithic View Components:**
   - `SixDayWorkout.tsx`: `1,059` lines
   - `Settings.tsx`: `1,006` lines
   - `Evolution.tsx`: `816` lines
   - `LandingPage.tsx`: `734` lines
   - `Dashboard.tsx`: `690` lines
   - `Leaderboard.tsx`: `638` lines
   Each combines layout, domain logic, sub-modals, and helper components in one file, triggering broad React re-renders on local state changes (e.g., typing a note, ticking a timer, or editing a slider).
7. **Mobile GPU & Compositor Pressure:**
   - Combining up to 4 stacked `fixed inset-0` layers in `Background.tsx`, `.theme-atmosphere` full-viewport masked CSS grid (`48px` repeat), `backdrop-blur-xl` across `Navigation` sidebar/bars and `SystemStatusBar`, custom `<video autoPlay loop>` backgrounds, and CSS `filter: blur(...)` can drop frame rates on mobile devices and low-power laptops.
   - CSS blur on full-bleed background images scales up (`transform: scale(1.01)`), though `Background.tsx` caps it at `4px`.

---

## 9. Protected Functionality Checklist

Any visual or architectural redesign **must preserve 100% behavioral parity** for the following verified contracts:

### Authentication, Session & Account Integrity
- [ ] Email/password login (`?view=auth&mode=login`) & signup (`?view=auth&mode=signup`) with codename trimming (`3–20` chars) & uniqueness notice.
- [ ] "Stay signed in" persistence toggle (`localStorage` vs `sessionStorage`).
- [ ] Conditional Google OAuth login when Supabase `/auth/v1/settings` enables Google (`signInWithGoogle`).
- [ ] Password recovery trigger (`Auth.tsx` modal & `Settings.tsx`) and `?reset=1` / `?view=reset-password` recovery completion (`ResetPassword.tsx`).
- [ ] Offline/local fallback mode (`stryven-offline-user` / `discipline-system-v1`) when Supabase env vars are unconfigured.
- [ ] Multi-account isolation (`stryven-active-user-v1` + `stryven-six-day-workout-owner-v1`) preventing state bleed across sign-out/sign-in.

### Authoritative Progression, Anti-Cheat & Streak Logic
- [ ] Server-authoritative RPC mutation pipeline (`dispatch_stryven_action`, `save_user_preferences`, `stryven_perform_daily_rollover`) with optimistic local updates and automatic rollback + `cloudError` `Retry Sync` banner on server failure.
- [ ] Core task XP locking (`isCanonicalCoreTask`), custom task XP bounds (`0..200`, `MAX_CUSTOM_TASK_XP`), slot limits (`20` Main, `15` Extra), and `10,000` daily XP cap (`DAILY_XP_CAP`).
- [ ] One-way daily quest completion & local midnight rollover (`reconcileDailyResetStreak` & `applyDailyStreakActivity`).
- [ ] **Streak & Streak Shield Continuity** (including `20261203000000_fix_streak_shield_rollover.sql` behavior: consuming 1 shield on a single missed day preserves streak and advances `lastActiveDate` safely so subsequent same-day actions do not reset streak).
- [ ] Training session minimum duration enforcement (`>= 30s` elapsed, capped at `MAX_WORKOUT_SESSION_SECONDS`, persisting active timer across reloads via `stryven-active-workout-session-v1`).

### Modules, Data, Privacy & Export
- [ ] All 8 authenticated modules (`Dashboard`, `Quests`, `Training`, `Evolution`, `Challenges`, `Leaderboard`, `Hunter Profile`, `Settings`) and public funnel (`Landing`, `Auth`, `ResetPassword`).
- [ ] 20-rank canonical threshold table (`src/data/ranks.ts`), deterministic Skill Tree evaluation (`src/data/skillTree.ts` + `evaluateRequirement`), Boss Trials (`src/data/challenges.ts`), Milestones (`src/data/milestones.ts`), and Rank Rewards (`Titles`, `Frames`, `Auras`, `Badges`).
- [ ] Leaderboard 3 modes (`global`, `weekly`, `streak`), ISO week reset (`getWeekKey`), graceful legacy-column query fallback, and instant opt-out deletion (`hide_my_leaderboard_entry` via Leaderboard or Settings).
- [ ] Portrait & custom background uploads (`uploadBackground` -> Supabase `backgrounds` bucket signed URLs + local compressed dataURLs for workout exercises).
- [ ] Full JSON backup export (`stryven-backup-<date>.json`), Reset Progress confirmation, and Service Worker cache clearing.

### URL, PWA, Theme & Accessibility Contracts
- [ ] Query-parameter navigation (`?view=...`, `?mode=...`, `?reset=1`, `?autostart=1`), all `VIEW_ALIASES` (`missions`, `training`, `analytics`, `progress`, `ranks`, `rankings`), and `public/_redirects`.
- [ ] PWA assets (`manifest.json`, `sw.js`, `usePWA`, `InstallButton` / iOS instructions).
- [ ] All 8 `data-theme` presets (`void`, `nexus`, `eclipse`, `titan`, `forge`, `shogun`, `rogue`, `overdrive`) and 3 root accessibility attributes (`data-reduced-motion`, `data-high-contrast`, `data-compact-density`).

---

## 10. Recommended Redesign Priorities

### Priority 1 — Architectural Cleanup & Store Refactor (Zero Visual Regression)
1. **Unpack & Decouple `src/store/useStore.ts`:** Reformat and move singleton timers/listeners (`30s` rollover check, `focus`, `visibilitychange`, `beforeunload`, `4s` leaderboard debounce) into a single root `<StoreProvider>` so timers mount once instead of 5+ times.
2. **Purge or Quarantine Dead RPG Code:** Isolate or remove unused legacy imports (`battlepass.ts`, `chests.ts`, `dungeons.ts`, most of `story/`, unused `Confetti.tsx` / `entitlements.ts` if not planned) after verifying no cloud RPC column expectation depends on them.
3. **Standardize Utilities & Wire Unit Tests:** Replace duplicated `dateKeyLocal`/`formatDuration` helpers with `src/lib/streak.ts` + shared `src/lib/format.ts`; add `"test": "node --experimental-strip-types --test src/lib/*.test.ts"` (or Node 22+ native TS test runner) to `package.json` and `.github/workflows/quality.yml`.

### Priority 2 — Design System Tokens, Shell & Accessible Primitives
1. **Complete Theme Token Coverage (`src/theme.css`):** Define full `--ink-700..100`, `--frost-*`, `--gold-*`, and chart tooltip/surface tokens per theme (eliminating cool slate leakage on `titan`, `forge`, `shogun` and hardcoded `#0d111a` / `#070a12` colors). Rename `ember` -> `accent` semantically in `tailwind.config.js` and remove unused `emerald2`.
2. **Unify Modals & Drawers (`src/components/ui/Modal.tsx`):** Migrate all bespoke dialogs (`Auth`, `Missions`, `InstallButton`, `SixDayWorkout` portals, `Navigation`/`LandingPage` drawers) onto one portal-based `<Dialog>` / `<Drawer>` primitive with focus trapping, focus return, body scroll-lock, consistent `z-index` layering, and keyboard navigation.
3. **Extract Shared Primitives:** Consolidate `StatCard`, `MetricTile`, `ProgressMeter`, `TabBar`, and `SectionCard` into `src/components/ui/`, and replace `<12px` micro-text (`9px`/`10px`/`11px`) with accessible `12px+` typographic scales.
4. **Add Mobile Safe-Area Support & Fix 1s Clocks:** Add `env(safe-area-inset-bottom)` padding to mobile bottom navigation + toast positioning; switch `SystemStatusBar` clock to a minute-aligned timer; isolate Dashboard's midnight countdown into a tiny leaf `<ResetCountdown />` component so the full Dashboard doesn't re-render every second.

### Priority 3 — Asset & Bundle Optimization
1. **Split & Lighten Charts:** Isolate `recharts` into its own lazy chunk (or replace Dashboard's single `AreaChart` with a lightweight native SVG sparkline) so Dashboard stops pulling `~374 KB` of chart code on initial login.
2. **Optimize Landing Illustrations:** Convert the two `620–640 KB` JPEGs (`1.26 MB` total) to responsive `WebP`/`AVIF` assets (`< 150 KB` each) with explicit `width`/`height` and `loading="lazy"` on below-the-fold imagery.
3. **Fix Manifest Shortcut:** Update `public/manifest.json` `./?view=training` to canonical `./?view=workout`.

### Priority 4 — Page-by-Page UX Redesign & First-Run Onboarding
1. **Add Optional Guided Onboarding:** After first signup (or when `history.length === 0 && xp === 0` and not dismissed), present a concise 3-step setup (Codename & Theme, Select Starter Quests, Name 6-Day Split) directly writing through existing RPCs.
2. **Fix High-Impact UX Defects:**
   - Add `<ConfirmModal danger />` before deleting Main/Extra Quests, expose `reorderMainTask` up/down controls + `category` selector, and unify icon style (Lucide icons over mixed raw emojis).
   - Remove duplicate `{mod.headline}` text on `LandingPage.tsx`; include Settings in `LandingPreview` (8/8 modules); align password minimum (`8` chars) across `Auth` and `ResetPassword` (matching Supabase Auth policy).
   - Align `Settings` Blur slider max (`4px` or raise `Background.tsx` clamp cleanly if GPU-safe), clarify/wire Notification preferences (or explicitly label in-app vs OS notifications cleanly), and allow inline codename/avatar editing directly from `Profile`.
   - Decompose `SixDayWorkout.tsx` (`1,059L`) and `Settings.tsx` (`1,006L`) into clean subcomponents; show all **20 ranks** on `Evolution` Rank Ladder; give Skill Tree clear tier connectors.
   - Deduplicate `Dashboard` KPI repetition into a cleaner hero -> execution -> momentum hierarchy.

---

## 11. Risks and Implementation Considerations

1. **Supabase Schema & Pending Migrations Coupling:**
   - Six SQL migrations (`20261114000000` through `20261203000000`) exist locally in `supabase/migrations/`, and `Leaderboard.tsx` + `SixDayWorkout.tsx` contain explicit fallback branches (`PGRST204` / `42703`) in case production Postgres lacks extended columns (`weekly_xp`, `best_streak`, or `syrox_user_exercises`). Redesign work must verify live Supabase migration parity before removing any defensive column fallback or modifying RPC signatures (`dispatch_stryven_action`, `save_user_preferences`).
2. **Legacy `SixDayWorkout` & `story/` Dependency:**
   - `SixDayWorkout.tsx` still imports `ALL_CHAPTERS` from `src/data/story` and invokes `completeStoryMission` / `stryven-story-workout-events-v1`. Removing `src/data/story/` blindly will break `SixDayWorkout.tsx` compilation unless decoupled cleanly first, and custom workout split storage currently relies primarily on client `localStorage` (`stryven-six-day-workout-v1`) rather than a guaranteed server `workout_plans` table.
3. **CSS Theme Inheritance Risk:**
   - Because `src/index.css`, Tailwind utilities, and custom scrollbars mix CSS RGB triplet variables (`rgb(var(--theme-line) / 0.14)`) with hardcoded Tailwind defaults (`border-white/10`, `bg-black/75`), expanding theme variables across all 8 presets requires keeping RGB space-separated triplet syntax (`R G B`, not hex) everywhere Tailwind `<alpha-value>` opacity modifiers are used.
4. **LocalStorage Key & Migration Stability:**
   - Existing users have persisted data under `discipline-system-v1`, `stryven-active-user-v1`, `stryven-custom-bg-color`, `stryven-six-day-workout-v1`, `stryven-workout-history-v1`, and `pwa-install-dismissed`. Key names and JSON shapes must remain backward-compatible across the redesign.
5. **No Automated Test Gate in CI or `package.json`:**
   - `.github/workflows/quality.yml` checks `typecheck`, `lint`, and `build` only. Without adding `src/lib/*.test.ts` execution and Playwright/DOM checks (or component refactor guards), subtle regressions in streak rollover, anti-cheat bounds, or focus management could slip through `vite build`.
6. **iOS Safari PWA Constraints:**
   - `apple-mobile-web-app-status-bar-style: black-translucent`, custom `<input>` `16px` zoom rules, safe-area insets, and absence of `beforeinstallprompt` on iOS require any new sticky headers, bottom sheets, and install flows to be tested explicitly on mobile WebKit viewports (`390px`) alongside desktop (`1280px+`).
