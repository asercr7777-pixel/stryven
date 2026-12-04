# STRYVEN — Phase 1: Measurable Acceptance Criteria

**Product:** STRYVEN — Personal Development Operating System  
**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Paired Blueprint:** `docs/STRYVEN_PHASE_1_AAA_DESIGN_BLUEPRINT.md`  
**Paired Plan:** `docs/STRYVEN_PHASE_1_IMPLEMENTATION_PLAN.md`  
**Verification Status:** Verified (`docs/STRYVEN_PHASE_1_FINAL_REPORT.md`)

### Sign-Off Summary
- [x] Visual Quality (`AC-VQ-01` – `AC-VQ-05`)
- [x] Usability (`AC-US-01` – `AC-US-06`)
- [x] Responsive Behavior (`AC-RS-01` – `AC-RS-04`)
- [x] Accessibility (`AC-AX-01` – `AC-AX-04`)
- [x] Performance (`AC-PF-01` – `AC-PF-04`)
- [x] Functional Preservation (`AC-FN-01` – `AC-FN-04`)
- [x] Authentication (`AC-AU-01` – `AC-AU-03`)
- [x] Routing (`AC-RT-01` – `AC-RT-02`)
- [x] Themes (`AC-TH-01` – `AC-TH-02`)
- [x] PWA Behavior (`AC-PW-01` – `AC-PW-02`)
- [x] Regression Testing (`AC-RG-01` – `AC-RG-03`)

---

## 1. Visual Quality Criteria
- **AC-VQ-01 (Art Direction Cohesion):** Every public, auth, and console screen uses the **Cinematic Hybrid ("Aegis Obsidian")** token system—single-elevation surfaces (`.sv-panel`), flat interactive rows (`.sv-well`), hairline dividers, and calibrated radial glow strictly <= 14% peak opacity.
- **AC-VQ-02 (Zero Anti-Slop Artifacts):** Zero `border-l-4` accent bars, zero decorative `animate-pulse` status dots, zero `//` code-comment headings, zero static pill capsules around dates/categories/counts, zero ghost watermarks, and zero raw emojis inside navigation/toolbar UI chrome.
- **AC-VQ-03 (Landing Copy & Preview Accuracy):** Zero duplicate `{mod.headline}` headings on Landing modules; `LandingPreview` exposes all **8** authenticated modules including `Settings`.
- **AC-VQ-04 (Typographic Discipline):** Strictly 3 fonts (`Chakra Petch`, `Plus Jakarta Sans`, `JetBrains Mono`) with `tabular-nums` on every numeric KPI, timer, countdown, and table column. Zero `text-[9px]`, `text-[10px]`, or `text-[11px]` utility classes anywhere in `src/`.
- **AC-VQ-05 (Distinct Page Compositions):** Dashboard, Quests, Training, Evolution, Challenges, Leaderboard, Profile, and Settings each implement their purpose-built structural layout rather than cloning generic 4-card grids.

## 2. Usability Criteria
- **AC-US-01 (Optional First-Run Onboarding):** Newly initialized accounts (`xp === 0 && history.length === 0 && workoutSessions.length === 0`) see a concise 3-step onboarding flow with a visible, one-click `Skip setup` button; passing `?autostart=1` bypasses onboarding cleanly.
- **AC-US-02 (Destructive Action Safeguards):** Deleting any Main Quest or Extra Quest in Quests, or resetting a Workout Day / Account Progress, opens `<ConfirmModal danger />` with explicit `Cancel` and destructive confirmation buttons before mutating state.
- **AC-US-03 (Complete Quest Controls):** Users can reorder Main Quests (`up`/`down`) via `reorderMainTask`, assign category (`body | mind | spirit | work`) + description on custom Main Quests, and inspect clearly why canonical core quest XP is server-locked.
- **AC-US-04 (Honest Settings & Controls):** Background Blur slider `min`/`max` matches the exact pixel clamp executed in `Background.tsx`; Notification preferences accurately describe WebAudio SFX vs synced local reminder indicators without claiming non-existent OS push delivery.
- **AC-US-05 (Complete Rank & Profile Workflows):** Evolution Timeline displays all **20 ranks** (`E-Rank` through `The System Overlord`), Skill Tree visually connects Tier 1 -> 2 -> 3 per branch, and Hunter Profile supports inline editing of Codename, Avatar Emblem, Banner Color, and Name Color alongside portrait upload.
- **AC-US-06 (State Completeness):** Every data-driven surface exposes distinct Populated, Empty (with actionable CTA), Loading (geometry-matched skeleton/spinner), Error (with retry trigger), and Success feedback states.

## 3. Responsive Behavior Criteria
- **AC-RS-01 (Zero Horizontal Overflow):** `document.documentElement.scrollWidth <= window.innerWidth` holds true across all 11 screens at `390x844`, `768x1024`, `1024x768`, `1280x800`, and `1440x900`.
- **AC-RS-02 (Touch Target Floor):** 100% of interactive buttons, icon triggers, checkboxes, tabs, modal close buttons, and color swatches measure **>= 44x44px** computed hit area on mobile/touch viewports (`390x844`).
- **AC-RS-03 (15% Mobile Sticky Chrome Cap):** At `390x844`, combined height of mobile sticky Top Bar + fixed Bottom Nav Bar never exceeds `126px` (`<= 15%` of `844px`), and fixed Bottom Nav + Toasts respect `env(safe-area-inset-bottom)`.
- **AC-RS-04 (Adaptive Data Views):** Leaderboard renders its multi-column HTML table cleanly at `>= 1024px` (`lg:`) and switches to stacked high-readability cards below `1024px` so tablet viewports (`768px–1023px`) never suffer compressed 7-column squishing.

## 4. Accessibility Criteria
- **AC-AX-01 (WCAG AA Contrast Across All 8 Themes):** Normal text achieves `>= 4.5:1` contrast and large text/UI icons achieve `>= 3:1` contrast across all 8 presets plus enhanced contrast under `data-high-contrast="true"`.
- **AC-AX-02 (Dialog & Drawer Keyboard Trapping):** Opening any modal (`Auth` forgot password, `Missions` edit/confirm, `Training` exercise/history, `InstallButton`, `Settings` confirm, `Navigation` mobile drawer) moves initial focus inside, traps `Tab` / `Shift+Tab`, closes on `Escape`, locks body scroll, and returns focus to the triggering element on close.
- **AC-AX-03 (Roving Tab Keyboard Support & Focus Rings):** All segmented `tablist` components (`LandingPreview`, `Missions`, `Evolution`, `Challenges`, `Leaderboard`, `Settings`) support `ArrowLeft`/`ArrowRight` navigation; `:focus-visible` outlines remain crisp across all interactive elements.
- **AC-AX-04 (Accessibility Modes):** `data-reduced-motion="true"` and `@media (prefers-reduced-motion: reduce)` immediately flatten animation/transition durations (`<= 0.01ms`) including skipping animated `<SplashScreen>` progress sweep; `data-compact-density="true"` tightens container spacing without causing text clipping.

## 5. Performance Criteria
- **AC-PF-01 (Single Store Listener & Timer Instance):** Only **1** `30s` daily-reset `setInterval`, **1** `focus` listener, **1** `visibilitychange`/`beforeunload` pair, and **1** leaderboard debounce timer exist globally regardless of mounted child count.
- **AC-PF-02 (Zero 1Hz Parent Re-renders):** `TopBar` clock updates on minute boundaries only; Dashboard's midnight countdown updates strictly inside a self-contained leaf component without re-rendering Dashboard cards/Mission Board/Sparkline.
- **AC-PF-03 (Chart & Asset Payload Budgets):** Initial Dashboard load after login does **not** download `recharts` (`< 20 KB` incremental chart/view code on Dashboard; `recharts` split into its own chunk loaded on demand in `Evolution`); Landing page initial hero/showcase images total **< 350 KB** combined (`WebP`) vs legacy `1.26 MB`.
- **AC-PF-04 (Compositor-Only Transitions):** Hover, drawer, modal, and bar animations transition `transform` and `opacity` only (zero layout-thrashing width/height hover animations).

## 6. Functional Preservation Criteria
- **AC-FN-01 (Progression & Anti-Cheat Parity):** Canonical core task XP values, custom task caps (`0–100` custom / `<= 200` max task XP), `10,000` daily XP cap, slot limits (`20` Main / `15` Extra), and `>= 30s` workout minimum remain strictly enforced client-side and via `dispatch_stryven_action`.
- **AC-FN-02 (Streak & Shield Rollover Parity):** Missing 1 calendar day with `streakShield > 0` consumes 1 shield, preserves `streak`, updates `lastActiveDate` cleanly, and increments streak without resetting on subsequent same-day actions.
- **AC-FN-03 (Cloud Sync, Rollback & Offline Fallback):** Optimistic mutations dispatch existing Supabase RPC signatures untouched; simulated RPC errors surface the `Cloud sync paused` banner with functional `Retry Sync` and state rollback.
- **AC-FN-04 (Existing Data Compatibility):** Existing `localStorage` payloads (`discipline-system-v1`, `stryven-six-day-workout-v1`, `stryven-workout-history-v1`, `stryven-custom-bg-color`) and exported JSON backups parse and hydrate without data loss or account cross-bleed.

## 7. Authentication Criteria
- **AC-AU-01 (Full Auth Flows):** Email/password Sign In, Signup (with codename `3–20` chars & conflict notice), `Stay signed in` storage selection, conditional Google OAuth (strictly respecting `/auth/v1/settings`), Forgot Password modal, and `?reset=1` / `?view=reset-password` update flow all function end-to-end.
- **AC-AU-02 (Unified Password Rule):** Signup and `ResetPassword` enforce the identical **8-character minimum** with live strength/match validation and clear error/success inline alerts + toasts.
- **AC-AU-03 (Offline Fallback Parity):** When Supabase env vars are unconfigured, users can still sign in/sign up into local `stryven-offline-user` mode with clear status explanation.

## 8. Routing Criteria
- **AC-RT-01 (Query-Param & Alias Preservation):** Root `/`, `?view=dashboard|quests|workout|evolution|challenges|leaderboard|profile|settings`, `?view=auth&mode=login|signup`, `?reset=1`, `?autostart=1`, and all 6 aliases (`missions`, `training`, `analytics`, `progress`, `ranks`, `rankings`) resolve identically.
- **AC-RT-02 (History Navigation & Auth Gating):** Unauthenticated deep-links (`?view=quests`) gate cleanly at `<Auth />`; authenticated redirects strip public `mode`/`landing` parameters cleanly; browser Back/Forward (`popstate`) navigates accurately between views without stale state.

## 9. Themes Criteria
- **AC-TH-01 (All 8 Presets Complete):** Switching between `void`, `forge`, `nexus`, `shogun`, `titan`, `rogue`, `eclipse`, and `overdrive` updates canvas, surface steps, ink temperature, primary accent, secondary telemetry, borders, ambient wash, charts, and splash/auth styling immediately with zero color leakage.
- **AC-TH-02 (Persistence):** Chosen theme persists across reloads (`discipline-system-v1` + `save_user_preferences`) and syncs `data-theme` on both `<html>` and `<body>`.

## 10. PWA Behavior Criteria
- **AC-PW-01 (Manifest & Shortcut Canonicalization):** `public/manifest.json` passes valid JSON schema and uses canonical `./?view=workout` for the Training shortcut alongside valid icon paths.
- **AC-PW-02 (Service Worker & Install Flow):** `public/sw.js` registers cleanly on idle, caches shell assets, serves offline fallback cleanly, clears caches on explicit user action in Settings -> App & Data, and `<InstallButton />` exposes native install prompt or iOS manual instructions inside `<Dialog>`.

## 11. Regression Testing Criteria
- **AC-RG-01 (Unit Tests Pass):** `npm test` executes all `src/lib/*.test.ts` suites (plus `format.test.ts`) with **100% pass rate (0 failures)**.
- **AC-RG-02 (Static Quality Gate Pass):** `npm run typecheck`, `npm run lint`, and `npm run build` exit with code `0` and zero TypeScript/ESLint errors.
- **AC-RG-03 (Browser Verification Gate Pass):** Headless Playwright runs across Desktop (`1440x900`) and Mobile (`390x844`) record **0 uncaught page errors**, **0 broken images (`naturalWidth === 0`)**, **0 horizontal overflow**, and visually verified screenshots/snapshots across all core journeys before final sign-off.
