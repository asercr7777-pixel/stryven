# STRYVEN — Phase 1: Implementation Plan & Audit Resolution Matrix

**Product:** STRYVEN — Personal Development Operating System  
**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Paired Blueprint:** `docs/STRYVEN_PHASE_1_AAA_DESIGN_BLUEPRINT.md`  
**Audit Baseline:** `docs/STRYVEN_PHASE_1_AUDIT.md`  
**Implementation Status:** Complete — Stages 1 through 6 verified (`docs/STRYVEN_PHASE_1_FINAL_REPORT.md`)

### Completion Checklist
- [x] Stage 1 — Foundation, Store Context Refactor & Pure Utility Consolidation
- [x] Stage 2 — Complete Theme Token System & Shared UI Primitives
- [x] Stage 3 — Experience A (Landing) & Experience B (Auth + ResetPassword)
- [x] Stage 4 — Application Shell, Optional Onboarding & Primary Daily Loop
- [x] Stage 5 — Progression, Competitive & Configuration Modules
- [x] Stage 6 — Automated Logic Verification, Bundle Check & Visual QA Loop

---

## 1. Execution Sequence (Low-Risk Phased Rollout)

Implementation executes in **6 strict, non-breaking vertical slices** after user approval. Database schemas, Supabase RPC signatures, and authentication providers remain untouched throughout.

### Stage 1 — Foundation, Store Context Refactor & Pure Utility Consolidation
- Unpack and format `src/store/useStore.ts` (`64.7 KB` minified single-line) into clean modular TypeScript and wrap `<App />` in `<StoreProvider>` so side effects (`30s` daily-reset interval, `focus`, `beforeunload`, `visibilitychange`, `4s` leaderboard sync timer) run **once globally** instead of multiplying per component caller.
- Consolidate duplicated local date/time formatting helpers (`Dashboard.tsx`, `Evolution.tsx`, `SixDayWorkout.tsx`, `defaults.ts`) onto `src/lib/streak.ts` (`getLocalDateKey`) and a shared `src/lib/format.ts` (`formatDuration`, `formatCompactNumber`).
- Quarantine or cleanly prune unused legacy RPG bundle imports (`battlepass.ts`, `chests.ts`, `dungeons.ts`, `entitlements.ts`) only after verifying cloud RPC compatibility (`AppState` payload keys preserved seamlessly via lightweight defaults if server expects optional fields). Decouple `SixDayWorkout.tsx` from `src/data/story` dead references where safe.
- Add `"test": "npx tsx --test src/lib/*.test.ts"` to `package.json` (or invoke `npx --yes tsx --test` cleanly without altering CI unless requested) and verify all 6 existing `src/lib/*.test.ts` suites pass green before UI refactoring begins.

### Stage 2 — Complete Theme Token System & Shared UI Primitives
- Upgrade `src/theme.css` and `tailwind.config.js` so **all 8 themes** (`void`, `forge`, `nexus`, `shogun`, `titan`, `rogue`, `eclipse`, `overdrive`) define the complete RGB-triplet surface, ink (`--ink-primary..subtle`), accent (`accent-*`), secondary telemetry, hairline border, and status variable sets—eliminating theme leakage and hardcoded dark hex strings.
- Upgrade `src/index.css` with `.sv-panel`, `.sv-well`, `.sv-divider`, `>= 12px` typographic floor, accessible button/input classes, and iOS safe-area utilities.
- Build unified accessible UI primitives under `src/components/ui/`:
  - `Dialog.tsx` & `Drawer.tsx` (Portal, scroll-lock, `Escape`, focus trap, focus return, `z-index` layering)
  - `StatTile.tsx`, `MetricRing.tsx`, `ProgressBar.tsx`, `SegmentedTabs.tsx` (with arrow-key roving focus), `SectionHeader.tsx`, `Skeleton.tsx`
  - Refactor `SplashScreen.tsx` to read CSS theme variables and skip sweep cleanly under `reducedMotion`.

### Stage 3 — Experience A (Landing) & Experience B (Auth + ResetPassword)
- Convert the 2 oversized Landing JPEGs (`1.26 MB`) into responsive `WebP` assets (`< 160 KB` each) with explicit dimensions and fallback containers.
- Rebuild `LandingPage.tsx` + `LandingPreview.tsx` (adding `Settings` as the 8th module tab, removing duplicate `{mod.headline}` text, enforcing the 3-zone header contract, and building the 6-chapter editorial narrative).
- Rebuild `Auth.tsx` & `ResetPassword.tsx` using the Obsidian Gateway split layout, unifying the **8-character password minimum** across Signup and ResetPassword, migrating Forgot Password onto `<Dialog>`, and preserving exact existing Email/Password, `Stay signed in`, conditional Google OAuth, and offline local fallback behavior.

### Stage 4 — Application Shell, Optional Onboarding & Primary Daily Loop
- Rebuild `Navigation.tsx` + `SystemStatusBar.tsx` (minute-aligned clock, zero-blur-thrashing mobile bottom bar with `env(safe-area-inset-bottom)`, `<= 15%` sticky cap, unified `<Drawer>` for mobile "More", `ToastContainer` safe-area positioning).
- Implement optional, skippable 3-step `<OnboardingWizard />` (`src/components/onboarding/OnboardingWizard.tsx`) gated strictly on `xp === 0 && history.length === 0 && workoutSessions.length === 0` and `?autostart=1` bypassable.
- Rebuild `Dashboard.tsx` (Command Deck layout, isolated `<ResetCountdown />` leaf component, lightweight native SVG 14-day XP trajectory eliminating eager `recharts` load on login).
- Rebuild `Missions.tsx` (Quests Tactical Ledger: `<ConfirmModal danger />` on deletes, `reorderMainTask` up/down UI controls, category selector + description support, Lucide category icons).
- Decompose & rebuild `SixDayWorkout.tsx` into modular `src/components/training/` subcomponents (`SessionTimerDeck.tsx`, `RestTimerBar.tsx`, `ExerciseRow.tsx`, `ExerciseFormModal.tsx`, `WorkoutHistoryDrawer.tsx`, `FocusModeShell`).

### Stage 5 — Progression, Competitive & Configuration Modules
- Decompose & rebuild `Evolution.tsx` under `src/components/evolution/` (lazy-loaded theme-aware Recharts `AnalyticsPanel`, `AttributesGrid`, spatial connected SVG/CSS `SkillTreeGraph`, `TimelinePanel` displaying **all 20 ranks** + crisp 12px-min 28-day streak calendar). Also isolate `recharts` in `vite.config.ts` `manualChunks`.
- Rebuild `Challenges.tsx` (Daily/Weekly tactical strips + high-impact Boss Trial dossiers + Milestone Honors grid).
- Rebuild `Leaderboard.tsx` (Architectural Top 3 Podium + `lg:` desktop table transition / `< lg` mobile cards + opt-out privacy + pagination).
- Rebuild `Profile.tsx` (Unified Identity Dossier with inline Codename/Emblem/Name-Color editing, Rank Rewards queue, Loadout locker, and stats).
- Decompose & rebuild `Settings.tsx` under `src/components/settings/` (`AppearanceTab` fixing blur slider parity, `PersonalizationTab`, `AccountTab`, `PrivacyTab`, `NotificationsTab` clarifying real WebAudio SFX vs routine preference flags, `AccessibilityTab`, `AppDataTab` reading shared `APP_VERSION`).
- Update `public/manifest.json` shortcut `./?view=training` -> canonical `./?view=workout`.

### Stage 6 — Automated Logic Verification, Bundle Check & Visual QA Loop
- Run `npm run typecheck`, `npm run lint`, `npm run build` (inspect chunk sizes, confirming `recharts` lazy split and reduced initial JS/image payload), and `npx --yes tsx --test src/lib/*.test.ts`.
- Run headless Playwright verification (`1440x900` desktop & `390x844` mobile) across Landing, Auth, Onboarding, all 8 app screens, all 8 themes, modal keyboard traps, and reduced-motion/high-contrast/compact-density toggles.

---

## 2. Target Component & File Architecture

```text
src/
├── lib/
│   ├── auth.tsx                  # Preserved auth contract
│   ├── format.ts                 # NEW: unified formatDuration, formatCompactXp, clamp utils
│   ├── progression.ts            # Preserved anti-cheat, bounds, RequirementEvaluator
│   ├── streak.ts                 # Canonical getLocalDateKey & streak/shield math
│   ├── leaderboard.ts            # Preserved normalization, sorting, pagination
│   ├── navigation.ts             # Canonical ViewId + VIEW_ALIASES + grouped Nav metadata
│   ├── sound.ts                  # Preserved WebAudio SFX
│   ├── supabase.ts               # Preserved Supabase client
│   └── version.ts                # NEW: shared APP_VERSION constant ('2.1.1')
├── store/
│   ├── StoreContext.tsx          # NEW: <StoreProvider> mounting singleton timers/listeners ONCE
│   ├── useStore.ts               # Cleanly formatted store hook consuming StoreContext + RPCs
│   ├── defaults.ts               # Reuses streak.ts date helpers
│   └── types.ts                  # Cleanly typed interfaces (preserving serialized keys)
├── components/
│   ├── ui/
│   │   ├── Dialog.tsx            # NEW: Accessible portal modal + ConfirmModal (focus trap)
│   │   ├── Drawer.tsx            # NEW: Accessible slide-up/side drawer (focus trap)
│   │   ├── SegmentedTabs.tsx     # NEW: Keyboard-navigable ARIA tablist
│   │   ├── StatTile.tsx          # NEW: Unified KPI / Attribute tile replacing duplicates
│   │   ├── MetricRing.tsx        # NEW: Lightweight SVG completion ring
│   │   ├── ProgressBar.tsx       # NEW: Compositor-friendly progress indicator
│   │   ├── PageHeader.tsx        # Refined page anchor header
│   │   ├── EmptyState.tsx        # Refined empty/offline state
│   │   ├── ErrorBoundary.tsx     # Preserved
│   │   ├── RankBadge.tsx         # Theme/rank crest renderer
│   │   ├── UserAvatar.tsx        # Portrait & fallback emblem renderer
│   │   ├── XpBar.tsx             # Level progression bar
│   │   └── Toast.tsx             # Safe-area aware non-blocking toast stack
│   ├── shell/
│   │   ├── Navigation.tsx        # Refactored desktop rail + mobile bottom bar + Drawer
│   │   ├── TopBar.tsx            # Replaces SystemStatusBar (minute clock, clean breadcrumb)
│   │   └── Background.tsx        # Clamped/performant background layer engine
│   ├── onboarding/
│   │   └── OnboardingWizard.tsx  # NEW: Optional 3-step first-run setup
│   ├── landing/
│   │   ├── LandingPreview.tsx    # Upgraded 8/8 module interactive workstation
│   │   └── RankExplorer.tsx      # Extracted 20-rank interactive showcase
│   ├── training/                 # Decomposed from 1,059L SixDayWorkout.tsx
│   │   ├── SixDayWorkout.tsx     # Orchestrator & session persistence
│   │   ├── SessionTimerDeck.tsx  # Live clock + Focus mode + Finish validation
│   │   ├── RestTimerBar.tsx      # Countdown presets & audio chime
│   │   ├── ExerciseRow.tsx       # Responsive set/rep/completion row
│   │   ├── ExerciseModal.tsx     # Portal <Dialog> + 640px canvas image compression
│   │   └── WorkoutHistory.tsx    # Recent sessions + breakdown <Dialog>
│   ├── evolution/                # Decomposed from 816L Evolution.tsx
│   │   ├── AnalyticsCharts.tsx   # Lazy-loaded Recharts 4-chart studio
│   │   ├── DailyInspector.tsx    # Date picker + daily notes
│   │   ├── SkillTreeGraph.tsx    # Spatial connected 6x3 node graph + inspector
│   │   └── TimelinePanel.tsx     # 28-day calendar + full 20-rank ladder + logs
│   └── settings/                 # Decomposed from 1,006L Settings.tsx
│       ├── AppearancePanel.tsx
│       ├── PersonalizationPanel.tsx
│       ├── AccountPanel.tsx
│       ├── PrivacyPanel.tsx
│       ├── NotificationsPanel.tsx
│       ├── AccessibilityPanel.tsx
│       └── AppDataPanel.tsx
└── views/                        # Clean page orchestrators (<= 350L each)
    ├── LandingPage.tsx
    ├── Auth.tsx
    ├── ResetPassword.tsx
    ├── Dashboard.tsx             # Includes isolated <ResetCountdown /> + lightweight SVG chart
    ├── Missions.tsx
    ├── Evolution.tsx
    ├── Challenges.tsx
    ├── Leaderboard.tsx
    ├── Profile.tsx
    └── Settings.tsx
```

---

## 3. File-Level Impact Analysis

| Category | Exact Files | Action & Rationale |
| --- | --- | --- |
| **Styles & Tailwind** | `src/theme.css`, `src/index.css`, `tailwind.config.js` | Complete 8-theme RGB tokens, fix partial inheritance leak, rename `ember` -> `accent`, enforce `12px` floor, add safe-area & single-elevation helpers. |
| **Store & Libs** | `src/store/useStore.ts`, `src/store/defaults.ts`, `src/store/StoreContext.tsx` *(new)*, `src/lib/format.ts` *(new)*, `src/lib/version.ts` *(new)*, `src/lib/progression.ts` | Unpack minified store, mount side effects once in `<StoreProvider>`, centralize `formatDuration`/`getLocalDateKey`/`APP_VERSION`, prune dead bundle imports cleanly. |
| **Shell & PWA UI** | `src/main.tsx`, `src/App.tsx`, `src/components/Navigation.tsx`, `src/components/SystemStatusBar.tsx` -> `TopBar.tsx`, `src/components/Background.tsx`, `src/components/pwa/SplashScreen.tsx`, `src/components/pwa/InstallButton.tsx`, `public/manifest.json` | Theme-aware SplashScreen, `<StoreProvider>` wrapping, unified `<Dialog>`/`<Drawer>` for Install & Mobile nav, minute clock in TopBar, canonical `./?view=workout` shortcut in `manifest.json`. |
| **UI Primitives** | `src/components/ui/Modal.tsx` -> `Dialog.tsx` + `Drawer.tsx`, `Toast.tsx`, `XpBar.tsx`, `RankBadge.tsx`, `Confetti.tsx` *(retire or wire)*, plus new `SegmentedTabs.tsx`, `StatTile.tsx`, `MetricRing.tsx`, `ProgressBar.tsx` | Focus trapping & scroll-lock across every dialog/drawer; safe-area toast placement; eliminate duplicate local helper components across views. |
| **Views & Modules** | All files in `src/views/`, `src/components/SixDayWorkout.tsx`, `src/components/LandingPreview.tsx`, plus modular subfolders (`training/`, `evolution/`, `settings/`, `onboarding/`, `landing/`) | Full AAA redesign per blueprint; decompose 3 monoliths (`SixDayWorkout`, `Settings`, `Evolution`); add optional Onboarding; keep all core functionality intact. |
| **Static Media & Config** | `src/assets/images/*`, `vite.config.ts`, `package.json` | Optimize `1.26 MB` Landing JPEGs -> `WebP` (`~75–85%` reduction); add `recharts` manual chunk / lazy route split; add `npm test` script for `src/lib/*.test.ts`. |
| **Untouched / Strictly Protected** | `supabase/migrations/*`, `src/lib/auth.tsx` *(logic untouched)*, `src/lib/supabase.ts`, `src/lib/streak.ts`, `src/lib/leaderboard.ts`, `src/data/ranks.ts`, `src/data/skillTree.ts`, `src/data/challenges.ts`, `src/data/milestones.ts`, `.github/workflows/quality.yml` | Zero database schema/RPC alterations, zero CI tampering, zero auth provider additions. |

---

## 4. Existing Functionality Preservation Matrix

| Protected Capability | Source Contract / Mechanism | Preservation Strategy |
| --- | --- | --- |
| **Email Auth, Remember Me & OAuth** | `src/lib/auth.tsx`, `/auth/v1/settings` check, `stryven-offline-user` | Keep `AuthProvider` untouched; preserve conditional Google OAuth visibility check and offline sign-in fallback. |
| **Password Recovery & `?reset=1`** | `supabase.auth.resetPasswordForEmail`, `ResetPassword.tsx` (`updateUser`) | Preserve `?reset=1` and `?view=reset-password` route priority in `App.tsx` + toast/error alerts. |
| **Server-Authoritative Actions & Rollback** | `dispatch_stryven_action`, `save_user_preferences`, `stryven_perform_daily_rollover`, `cloudError` banner | Refactor `useStore` formatting & `<StoreProvider>` listener lifecycle ONLY—keep exact RPC names, parameter shapes, and rollback handler untouched. |
| **Anti-Cheat Bounds & Locks** | `CORE_TASK_POINT_MAP`, `isCanonicalCoreTask`, `MAX_CUSTOM_TASK_XP` (100/200 bounds), `DAILY_XP_CAP_DEFAULT` (10,000), `>=30s` session | UI edit modal preserves locked XP indicator on canonical core tasks; server & `progression.ts` validators stay identical. |
| **Streak & Shield Continuity** | `reconcileDailyResetStreak`, `applyDailyStreakActivity`, `getLocalDateKey` | Pure math in `src/lib/streak.ts` untouched and re-verified via `streak.test.ts`. |
| **6-Day Training Split & Timers** | `stryven-six-day-workout-v1`, `-owner-v1`, `-date-v1`, `ACTIVE_SESSION_KEY`, `WORKOUT_HISTORY_KEY`, optional `syrox_user_exercises` | Extracted modular training components read/write identical `localStorage` keys and issue identical `save_workout_session` payloads. |
| **Leaderboard Sync & Instant Opt-Out** | `sync_my_leaderboard_entry`, `hide_my_leaderboard_entry`, legacy `PGRST204` fallback | All 3 query fallback tiers, 3 sort modes, 10/page pagination, and instant hide/delete preserved intact. |
| **Query Routing & Aliases** | `?view=`, `?mode=`, `?reset=1`, `?autostart=1`, `VIEW_ALIASES` (`missions`, `training`, `analytics`, `progress`, `ranks`, `rankings`), `public/_redirects` | Route parser and `history.pushState`/`popstate` sync in `App.tsx` preserved identically. |
| **JSON Export, Reset & SW Cache** | `stryven-backup-<date>.json`, `resetAll`, `public/sw.js` `CLEAR_CACHE` | Preserved cleanly inside refactored `AccountPanel` and `AppDataPanel`. |
| **8 Themes & 3 Accessibility Modes** | `data-theme`, `data-reduced-motion`, `data-high-contrast`, `data-compact-density` | Synced identically to `<html>` & `<body>` by `App.tsx` / `StoreContext`. |

---

## 5. Complete Audit Resolution Matrix

| ID | Audit Problem | User Impact | Root Cause | Proposed Solution | Files Affected | Risk | Verification Required |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **A1** | Partial theme token overrides (`theme.css`) | Cool slate/cyan `void` colors clash on warm `titan`/`forge`/`shogun` themes | Only `[data-theme='void']` defines `--ink-700..100`, `--frost-*`, `--gold-*`; hardcoded hex in charts/SplashScreen | Define exhaustive RGB triplets for all 8 themes; rename `ember` -> `accent`; theme Recharts & SplashScreen via CSS vars | `src/theme.css`, `tailwind.config.js`, `SplashScreen.tsx`, `Evolution.tsx`, `Dashboard.tsx` | Med | Visual & contrast check across all 8 themes |
| **A2** | Store mounts duplicate `30s` timers & listeners (`useStore.ts:198`) | 5+ concurrent intervals/event listeners fire simultaneously across shell + views, causing memory & CPU churn | Side-effect `useEffect`s sit inside `useStore()` hook instead of a single root provider; file is 64KB single-line minified | Format `useStore.ts`, extract `<StoreProvider>` mounting timers/listeners once at root | `src/store/StoreContext.tsx`, `src/store/useStore.ts`, `src/App.tsx` | Med | Unit/runtime check verifying 1 timer instance & cloud rollover/sync parity |
| **A3** | Unchunked `Recharts` (~374 KiB) loaded eagerly on Dashboard | Slow initial authenticated render on low-end laptops & mobile | `Dashboard.tsx` imports `AreaChart` directly and `vite.config.ts` lacks a `recharts` manual chunk | Replace Dashboard chart with a lightweight native SVG trajectory visual; lazy-load Recharts in `Evolution` + isolate `recharts` in `vite.config.ts` | `src/views/Dashboard.tsx`, `src/components/evolution/AnalyticsCharts.tsx`, `vite.config.ts` | Low | Inspect `vite build` chunk report confirming Dashboard chunk size drop |
| **A4** | `1.26 MB` unoptimized Landing JPEGs | Slow public LCP on mobile connections | Raw `642 KB` + `623 KB` JPEGs imported directly into `LandingPage.tsx` | Convert/compress to responsive `WebP` (`< 160 KB` each) with `width`/`height` & lazy below-fold loading | `src/assets/images/*`, `src/views/LandingPage.tsx` | Low | Check asset sizes + Playwright network/rendering verification |
| **A5** | High-frequency 1s clocks re-render full components | `SystemStatusBar` re-renders 60x/min showing `HH:mm`; `Dashboard` re-renders entire 689L view every 1s | `setInterval(..., 1000)` state inside parent header & parent Dashboard | Align `TopBar` clock to minute boundary (`setTimeout` to next minute + `60s` interval); isolate `<ResetCountdown />` into a leaf component | `src/components/shell/TopBar.tsx`, `src/views/Dashboard.tsx` | Low | Verify `HH:mm` accuracy & `HH:mm:ss` countdown updates without parent render |
| **A6** | Zero Onboarding experience | New users face dense Dashboard + 6 unnamed training days cold | No guided post-signup calibration flow exists | Add optional, skippable 3-step `<OnboardingWizard />` (Theme/Codename -> Starter Quests -> Split Names) using real RPCs | `src/components/onboarding/OnboardingWizard.tsx`, `src/App.tsx` | Low | Test new-user flow + skip + `?autostart=1` bypass |
| **A7** | Unsafe instant quest deletion (`Missions.tsx`) | Single accidental click destroys custom quests & daily progress without warning | Delete buttons call `deleteMainTask`/`deleteCustomTask` directly instead of `<ConfirmModal>` | Wire `<ConfirmModal danger />` before executing any Main or Extra quest deletion | `src/views/Missions.tsx`, `src/components/ui/Dialog.tsx` | Low | Playwright test clicking delete -> canceling -> confirming |
| **A8** | Missing quest reorder & category/description UI (`Missions.tsx`) | Users cannot reorder quests or classify custom Main Quests | `reorderMainTask` and `category`/`description` exist in store/types but have no UI controls | Expose accessible up/down reorder buttons + category select (`body/mind/spirit/work`) & description input in Edit/Add dialog | `src/views/Missions.tsx` | Low | Test reorder persistence & category/description edit via store/reload |
| **A9** | Duplicate Landing `{mod.headline}` & 7/8 `LandingPreview` omission | Repetitive card headings + Settings missing despite "Eight Integrated Pages" claim | `LandingPage.tsx:380,383` renders `mod.headline` twice; `PREVIEW_TABS` omits `settings` | Redesign Landing with clean editorial capabilities + add `Settings` as 8th interactive preview tab in `LandingPreview` | `src/views/LandingPage.tsx`, `src/components/landing/LandingPreview.tsx` | Low | Snapshot check of all 8 preview tabs & zero duplicate copy |
| **A10** | Password length mismatch (`Auth: 6+` vs `ResetPassword: 8+`) | Confusion and potential rejection if server enforces 8 chars | Hardcoded `password.length >= 6` in `Auth.tsx:58` vs `>= 8` in `ResetPassword.tsx:13` | Enforce unified **8-character minimum** on Signup (preserving Login flexibility for older existing accounts if any, or gentle 8-char guidance on Signup + Reset) | `src/views/Auth.tsx`, `src/views/ResetPassword.tsx` | Low | Test signup validation rejects `<8` chars cleanly with clear hint |
| **A11** | Blur slider mismatch (`Settings: 0–20px` vs `Background: 0–4px`) | Users drag slider past 4px expecting stronger blur with zero visual change | `Background.tsx:26` clamps blur at `4px` while slider range is `0..20` | Align slider bounds (`0..12px` synced to `Background.tsx` with clean edge scale `scale(1.03)` OR `0..4px` exact cap) — recommend `0..4px` GPU-safe cap on low-end hardware! | `src/components/settings/AppearancePanel.tsx`, `src/components/Background.tsx` | Low | Verify slider `max` matches actual rendered `blur(...)` clamp |
| **A12** | Non-functional Notification reminder switches (`Settings.tsx`) | Switches imply push/scheduled notifications that never fire | State stores booleans only; no Web Push or scheduler exists | Reframe panel honestly as **"System Audio & Daily Reminder Preferences"** (clarifying SFX chimes work immediately while reminder toggles sync saved preference markers in-app without inventing fake OS push) | `src/components/settings/NotificationsPanel.tsx`, `src/components/shell/TopBar.tsx` | Low | Inspect Settings copy & test SFX toggle chime + state persistence |
| **A13** | Truncated Rank Ladder (`RANKS.slice(0, 10)`) & flat Skill Tree (`Evolution.tsx`) | High-level ranks 11–20 hidden; Skill Tree looks like flat lists | Hardcoded `.slice(0, 10)` in `Evolution.tsx:710`; branch layout lacks dependency connectors | Render **all 20 ranks** grouped into 4 eras; build connected SVG/CSS tier links across Tier 1 -> 2 -> 3 nodes | `src/components/evolution/TimelinePanel.tsx`, `src/components/evolution/SkillTreeGraph.tsx` | Low | Verify all 20 ranks render accurately across XP progression |
| **A14** | Profile vs Settings split (`Profile.tsx` vs `Settings.tsx`) | Users must jump to Settings to rename or pick avatar emblem; `BANNER_PRESETS` duplicated | Inline editing omitted from Profile; avatar uploads reuse `uploadBackground` helper cleanly | Add inline Codename/Emblem/Name-Color quick edit drawer/section on `Profile.tsx`; share `BANNER_PRESETS` from `src/data/collections.ts` | `src/views/Profile.tsx`, `src/components/settings/PersonalizationPanel.tsx`, `src/data/collections.ts` | Low | Test editing codename/emblem/banner from Profile & syncing to Settings/TopBar |
| **A15** | Fragmented bespoke modals & zero focus trapping | Keyboard users tab into obscured background; inconsistent `z-index` & missing scroll lock | 5 files hand-roll `fixed inset-0` dialogs/drawers instead of unified portal with focus trap | Build accessible `<Dialog>` & `<Drawer>` with scroll-lock, `Escape`, focus trap, & focus restore; migrate all dialogs/drawers | `src/components/ui/Dialog.tsx`, `Drawer.tsx`, `Auth.tsx`, `Missions.tsx`, `SixDayWorkout.tsx`, `InstallButton.tsx`, `Navigation.tsx`, `LandingPage.tsx` | Med | Keyboard Tab-trap & Escape-restore test on every modal/drawer |
| **A16** | Dashboard KPI spam, emoji/Lucide mix & `<12px` micro-text (50 hits) | Visual noise, amateur tone mix, cramped mobile legibility | Repeated local KPI cards (`StatCard`/`AttrTile`); `9px`/`10px`/`11px` utility classes | Consolidate into `<StatTile>`; replace UI emojis with monochrome Lucide icons; lift all text to `>= 12px` | `src/index.css`, `src/components/ui/StatTile.tsx`, all views | Low | Static grep check for `text-[9px]|text-[10px]|text-[11px]` returns `0` |
| **A17** | Mobile safe-area omission & sub-44px tap targets | Bottom bar & toasts risk colliding with iOS Home Indicator; 38–40px controls fail ergonomics | `Navigation.tsx:255` & `Toast.tsx` omit `env(safe-area-inset-bottom)`; overrides use `!min-h-[38px]` / `h-7 w-7` | Add `pb-[env(safe-area-inset-bottom)]` while keeping sticky chrome `<= 15%` height; raise interactive controls & swatches to `>= 44x44px`; move Leaderboard table breakpoint to `lg:` | `src/components/Navigation.tsx`, `Toast.tsx`, `Leaderboard.tsx`, `Profile.tsx`, `Missions.tsx` | Low | Mobile `390x844` Playwright layout & bounding-box audit |
| **A18** | Dead code bloat (`Confetti`, `entitlements.ts`, RPG data imports) & helper duplication | Unnecessary bundle bytes parsed on startup; duplicated date/duration math | `useStore.ts` imports unused RPG files; `Confetti` has 0 callers; `dateKeyLocal`/`formatDuration` copied 4x | Consolidate date/format helpers; either wire lightweight CSS `<Confetti>` selectively on Rank-Up/Boss Clear (respecting `reducedMotion`) or remove dead component cleanly; isolate legacy store data | `src/store/useStore.ts`, `src/lib/format.ts`, `src/components/ui/Confetti.tsx`, `Dashboard.tsx`, `Evolution.tsx`, `Profile.tsx` | Med | `tsc --noEmit`, `eslint .`, `vite build`, and bundle size comparison |
| **A19** | `manifest.json` alias & missing `npm test` script | Manifest uses alias `./?view=training`; 6 unit test suites aren't run via standard npm script | `manifest.json:45` uses legacy query param; `package.json` omits `test` | Update `manifest.json` shortcut to `./?view=workout`; add `"test": "npx tsx --test src/lib/*.test.ts"` in `package.json` | `public/manifest.json`, `package.json` | Low | Run `npm test` and validate manifest JSON |
| **A20** | Monolithic components (`SixDayWorkout` 1,059L, `Settings` 1,006L, `Evolution` 816L) & GPU compositor load | Broad re-renders, hard maintenance, heavier compositing on low-end mobile | Features & modals bundled inside giant view files; 4 stacked `fixed inset-0` layers + `.theme-atmosphere` mask + blur | Decompose into modular subcomponents (`training/`, `evolution/`, `settings/`); simplify `Background.tsx` layers & honor `reducedMotion` / low-overhead CSS | `src/components/SixDayWorkout.tsx`, `src/views/Settings.tsx`, `src/views/Evolution.tsx`, `src/components/Background.tsx` | Med | Render count & smooth scroll/interaction QA on desktop & mobile |

---

## 6. Performance Plan (Low-Power Hardware Target)

1. **Eliminate Unnecessary Render Cycles:**
   - Single `<StoreProvider>` timer/listener architecture removes 4–5 duplicate `30s` intervals and window focus/unload listeners.
   - Minute-aligned `TopBar` clock stops 60x/min top-bar re-renders.
   - Leaf `<ResetCountdown />` confines 1s ticks to a single `<span>` instead of re-rendering Dashboard's mission board, charts, and logs.
2. **Bundle Splitting & Payload Reduction:**
   - Replace Dashboard's Recharts `AreaChart` with a crisp zero-dependency SVG path/bar component (`< 3 KB`), deferring the `~374 KB` `recharts` chunk exclusively to `Evolution -> Analytics` via `React.lazy()`.
   - Add `recharts: ['recharts']` to `vite.config.ts` `manualChunks` for long-term HTTP cache stability.
   - Convert Landing JPEGs (`1.26 MB`) to responsive `WebP` (`< 320 KB` combined).
3. **Low-End Mobile Compositor Hygiene:**
   - Animate strictly `transform` and `opacity` (swap linear `width` animations on XP bars for `transform: scaleX(...)` where practical, or keep transition strictly GPU-friendly).
   - Remove redundant full-viewport `backdrop-blur-xl` layering where solid high-opacity matte surfaces (`bg-[rgb(var(--bg-elevated-1)/0.96)]`) look sharper and render significantly faster on budget GPUs.

---

## 7. Testing Plan, Regression Checklist & Risks

### Testing Pipeline
1. **Unit Logic Gate:** Run `npm test` (`npx tsx --test src/lib/*.test.ts`) verifying all 6 existing suites (`anticheat`, `entitlements`, `leaderboard`, `progression`, `quotes`, `streak`) plus newly added `format.ts` tests.
2. **Static Gate:** Run `npm run typecheck`, `npm run lint`, and `npm run build` cleanly with zero warnings/errors.
3. **Interactive Headless Browser QA (Playwright CLI):**
   - Desktop (`1440x900`) & Mobile (`390x844`) captures across Landing, Auth (Login/Signup/Forgot/Reset), Onboarding, and all 8 Authenticated modules.
   - Automated keyboard navigation sweep verifying focus traps on `<Dialog>` / `<Drawer>`, roving `tablist` arrows, and Escape restoration.
   - Theme sweep verifying visual integrity across all 8 `data-theme` presets + `data-high-contrast`, `data-reduced-motion`, and `data-compact-density`.

### Key Implementation Risks & Mitigations
- **Risk 1: `useStore.ts` Refactors Breaking Subtle Cloud Sync / Rollback Edge Cases.** *Mitigation:* Refactor `useStore.ts` first as a standalone commit/step without changing UI, run `tsc`, unit tests, and verify exact RPC payloads before touching any view.
- **Risk 2: Pending Database Migrations Skew in Live Supabase (`20261114000000`–`20261203000000`).** *Mitigation:* Preserve all existing defensive column fallbacks in `Leaderboard.tsx` (`PGRST204`/`42703`) and `SixDayWorkout.tsx` (`syrox_user_exercises`), and do not touch SQL schemas.
- **Risk 3: Removing Legacy `story/` or `AppState` Keys Breaking Deserialization.** *Mitigation:* Retain `AppState` TypeScript properties and `DEFAULT_STATE` shape for backward-compatible `localStorage` & JSON backup import, while decoupling active UI views from dead legacy modules.
- **Risk 4: Theme Variable Rename Breaking Unupdated Classes.** *Mitigation:* Keep temporary CSS alias fallback or run project-wide grep check confirming zero lingering `ember-*` / `frost-*` / `emerald2-*` references post-refactor.
