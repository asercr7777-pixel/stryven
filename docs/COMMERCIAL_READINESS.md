# STRYVEN — Commercial Readiness, Operations & Audit Disclosure

**Version:** `2.1.1` (Service Worker `v2.1.1`)  
**Target Branch:** `main` (`asercr7777-pixel/stryven`)  
**Runtime:** Static SPA + PWA (Vite / React 18 / TypeScript) backed by Supabase (Auth, Postgres RLS, Private Storage)

---

## 1. Architecture & Clean Project Structure

```text
/
├── .github/workflows/quality.yml   # CI quality gate (audit high, typecheck, lint, build)
├── docs/
│   ├── COMMERCIAL_READINESS.md     # Release runbook, licenses, asset provenance, disclosures
│   ├── MIGRATION_PROPOSALS.md      # Pre-redesign SQL proposals & rollback plans (unexecuted)
│   ├── STRYVEN_COMPLETE_AUDIT.md   # Repository transfer, security, SQL, dependency & QA audit
│   ├── STRYVEN_REDESIGN_READINESS.md # UI design system, technical debt & redesign architecture
│   └── STRYVEN_HANDOFF.md          # Current state, pending DB/GitHub tasks & next steps
├── public/
│   ├── _redirects                  # SPA fallback redirect rules
│   ├── icon.svg                    # STRYVEN vector brand emblem
│   ├── icons/                      # PWA PNG icon suite (72px..512px + maskable + apple-touch)
│   ├── manifest.json               # Web App Manifest (query-route paths & shortcuts)
│   ├── robots.txt                  # Search crawler rules
│   ├── sitemap.xml                 # Public Landing Page sitemap
│   └── sw.js                       # Service Worker (v2.1.1) static/image cache strategies
├── src/
│   ├── assets/images/              # Bundled Landing Page hero & evolution illustrations
│   ├── components/
│   │   ├── pwa/InstallButton.tsx   # Cross-platform PWA install trigger & iOS instruction modal
│   │   ├── ui/{Confetti,EmptyState,ErrorBoundary,Modal,PageHeader,RankBadge,Toast,UserAvatar,XpBar}.tsx
│   │   ├── Background.tsx          # Theme gradients + safe custom image/video backdrop
│   │   ├── LandingPreview.tsx      # Interactive landing showcase preview tabs
│   │   ├── Navigation.tsx          # Responsive desktop sidebar + mobile bottom bar
│   │   ├── SixDayWorkout.tsx       # 6-day training split, active session timer & history
│   │   └── SystemStatusBar.tsx     # Top bar status, cloud sync indicator & sound toggle
│   ├── data/                       # Ranks, tasks, challenges, milestones, skill tree, collections, landing
│   ├── hooks/usePWA.ts             # Service worker & beforeinstallprompt lifecycle
│   ├── lib/
│   │   ├── auth.tsx                # Supabase Auth session & offline-mode fallback provider
│   │   ├── backgroundUpload.ts     # MIME-checked upload + 1-year signed URL helper
│   │   ├── entitlements.ts         # Non-blocking future monthly/annual subscription entitlement resolver
│   │   ├── leaderboard.ts          # Global All-Time / Weekly / Streaks sync & sorting
│   │   ├── progression.ts          # 20-rank table, XP caps, quest caps, timer elapsed & sanitizer
│   │   ├── quotes.ts               # Deterministic daily & cycle quote selection
│   │   ├── sound.ts                # Web Audio API synth sound cues (no external audio assets)
│   │   ├── streak.ts               # Local-calendar streak validation & milestone tracking
│   │   ├── supabase.ts             # Sanitized Supabase client initializer
│   │   └── *.test.ts               # Node built-in test suites for core pure modules
│   ├── store/{defaults,types,useStore}.ts # Central store defaults, types, localStorage & cloud debounce sync
│   └── views/                      # LandingPage, Auth, ResetPassword + 8 authenticated views
└── supabase/migrations/            # Incremental SQL schema, RPC, RLS & storage policies
```

---

## 2. Environment Variable Guide

| Variable | Required | Exposure | Description |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Required for Cloud Sync / Auth | Public client (`VITE_*`) | Project HTTPS URL (`https://<project-ref>.supabase.co`). Normalized in `vite.config.ts` and `src/lib/supabase.ts` to strip trailing slashes or `/rest/v1`. |
| `VITE_SUPABASE_ANON_KEY` | Required for Cloud Sync / Auth | Public client (`VITE_*`) | Supabase public `anon` / publishable key. Safe for browser use **only** alongside strict RLS policies. |

**Critical Rules:**
- **Never** add `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or SMTP tokens to `.env` or any `VITE_*` variable.
- If `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` are omitted, STRYVEN gracefully runs in offline browser-local persistence mode (`stryven-offline-user` + `discipline-system-v1`).

---

## 3. Supabase Database & Storage Setup

### Core Tables & Policies (`supabase/migrations/`)
1. `public.profiles` — User profile identity (`id`, `username`, `avatar`, `avatar_color`, `banner_color`, `name_color`, `theme`, `updated_at`), RLS restricted to `auth.uid() = id`.
2. `public.user_state` — Authoritative JSONB progression payload (`state` + `updated_at`), direct client `INSERT`/`UPDATE`/`DELETE` revoked in `20261114020000`; `SELECT` restricted to `(select auth.uid()) = user_id`. All mutations execute exclusively through `public.save_user_preferences(jsonb, text)` (allowlisted cosmetic/config edits) and `public.dispatch_stryven_action(text, jsonb, text)` (`SECURITY DEFINER` progression ledger), plus defense-in-depth trigger `trg_enforce_user_state_progression`.
3. `public.workout_sessions` — Structured session log (`duration_seconds` bounded `0..14400` in RPC / `0..86400` in constraint), direct `INSERT`/`UPDATE`/`DELETE` revoked from `authenticated` in `20261114020000` and `20261119010000` (`SELECT` only; session logging runs via `dispatch_stryven_action('save_workout_session', ...)`).
4. `public.progression_events` — Immutable server-written idempotency & activity audit ledger (`UNIQUE (user_id, action_type, idempotency_key)`), `SELECT` restricted to owner.
5. `public.leaderboard` — Authenticated read-only standings (`SELECT` and owner-only `DELETE` for `authenticated`; direct `INSERT`/`UPDATE` revoked in `20261114000000`). All row creations/updates execute strictly server-side through `public.sync_my_leaderboard_entry(text)` (`SECURITY DEFINER`), deriving XP, weekly XP, rank tier, level, streak, discipline score, and quests completed directly from `public.user_state`.
6. `storage.objects` (`backgrounds` bucket) — Private bucket (`public = false` per `20260801094551`), `INSERT` / `SELECT` / `UPDATE` / `DELETE` scoped strictly to folder `(storage.foldername(name))[1] = auth.uid()::text`.
7. **Unmigrated Legacy/Client-Referenced Training Tables**: `src/components/SixDayWorkout.tsx` also attempts best-effort recovery/sync against `public.workout_plans` and `public.syrox_user_exercises`, whose `CREATE TABLE` migrations are absent from `supabase/migrations/` in this snapshot (missing tables degrade gracefully to `localStorage` key `stryven-six-day-workout-v1`). See `docs/MIGRATION_PROPOSALS.md` (Proposal B) for the pre-flight schema inspection queries and safe non-destructive DDL + RLS proposal.

### Migration Order Warning
The live Supabase database has historical applied migrations prior to `20261114000000`. Several early migration files in `supabase/migrations/` reflect incremental patches rather than a full clean bootstrap.
- **Do NOT** run blanket `supabase db push` against production without reconciling `supabase_migrations.schema_migrations`.
- Verify and apply in exact order via the Supabase SQL Editor:
  1. `20261114000000_leaderboard_weekly_and_streak_integrity.sql`
  2. `20261114010000_leaderboard_and_state_integrity_hardening.sql`
  3. `20261114020000_server_authoritative_user_state_anticheat.sql`
  4. `20261119000000_handle_new_user_username_conflict_and_guards.sql`
  5. `20261119010000_security_blocker_remediation.sql`
  6. `20261203000000_fix_streak_shield_rollover.sql`

---

## 4. Installation & Deployment Runbook

1. Install exact lockfile dependencies:
   ```bash
   npm ci
   ```
2. Run verification suite:
   ```bash
   npx --yes tsx --test src/lib/progression.test.ts src/lib/streak.test.ts src/lib/leaderboard.test.ts src/lib/quotes.test.ts src/lib/anticheat.test.ts src/lib/entitlements.test.ts
   npm run typecheck
   npm run lint
   npm run build
   ```
3. Configure hosting environment (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` in Vercel/host dashboard).
4. Configure SPA rewrite (`public/_redirects` included: `/* /index.html 200`) and ensure HTTPS is enforced so `navigator.serviceWorker` and PWA `beforeinstallprompt` activate cleanly.
5. In Supabase Dashboard → **Authentication → URL Configuration**, add your production origin plus `/?view=auth&reset=1` and `/?view=reset-password` redirect URLs to the allowlist.

---

## 5. Dependency & License Inventory

All dependencies audited directly against `node_modules/*/package.json` (`npm audit --omit=dev` and full `npm audit` both report **0** vulnerabilities, passing the CI gate `npm audit --audit-level=high`).

### Runtime Dependencies (`dependencies`)
| Package | Declared | Installed | License | Commercial Status |
| --- | --- | --- | --- | --- |
| `@supabase/supabase-js` | `^2.57.4` | `2.57.4` | `MIT` | Permissive — attribution in bundle/notice |
| `lucide-react` | `^0.344.0` | `0.344.0` | `ISC` | Permissive |
| `react` | `^18.3.1` | `18.3.1` | `MIT` | Permissive |
| `react-dom` | `^18.3.1` | `18.3.1` | `MIT` | Permissive |
| `recharts` | `^3.10.1` | `3.10.1` | `MIT` | Permissive |

### Development Dependencies (`devDependencies` — not shipped in runtime bundle)
| Package | Installed | License |
| --- | --- | --- |
| `@eslint/js` | `9.39.5` | `MIT` |
| `@tailwindcss/postcss` | `4.3.3` | `MIT` |
| `@types/react` | `18.3.11` | `MIT` |
| `@types/react-dom` | `18.3.0` | `MIT` |
| `@vitejs/plugin-react` | `5.2.0` | `MIT` |
| `eslint` | `9.39.5` | `MIT` |
| `eslint-plugin-react-hooks` | `5.1.0-rc` | `MIT` |
| `eslint-plugin-react-refresh` | `0.4.12` | `MIT` |
| `globals` | `15.11.0` | `MIT` |
| `postcss` | `8.5.31` | `MIT` |
| `tailwindcss` | `4.3.3` | `MIT` |
| `typescript` | `5.6.3` | `Apache-2.0` |
| `typescript-eslint` | `8.74.0` | `MIT` |
| `vite` | `7.3.7` | `MIT` |

---

## 6. Asset Ownership & Commercial Redistribution Risk Inventory

| Asset / Resource | Location | Status & Action Required Before Commercial Distribution |
| --- | --- | --- |
| **STRYVEN App Icons & SVG Emblem** | `public/icon.svg`, `public/icons/icon-*.png`, `public/icons/apple-touch-icon.png` | Custom project brand assets. Safe provided brand rights remain owned by the project publisher. |
| **Landing Page Illustrations** | `src/assets/images/stryven_hero_hunter_1794667267929.jpg`, `src/assets/images/stryven_evolution_monolith_1794667267470.jpg` | AI/project-supplied raster illustrations with UI fallback if unavailable. **Verify copyright/AI-generation terms** before commercial resale or third-party licensing. |
| **Google Fonts CDN** | `index.html` (`Chakra Petch`, `JetBrains Mono`, `Plus Jakarta Sans`) | Loaded at runtime from `fonts.googleapis.com` under SIL Open Font License (OFL 1.1). Falls back cleanly to system fonts offline; self-host `.woff2` files if offline air-gapped typography or zero-CDN privacy compliance (GDPR/strict CSP) is required. |
| **Web Audio Synth SFX** | `src/lib/sound.ts` | 100% procedural Web Audio API oscillators — zero external audio file copyright exposure. |
| **Removed Legacy Unreferenced Assets** | Previously in `public/*.webp.jpg`, `public/*.png.jpg`, `public/dungeon-*.jpg`, `public/shadow-guide.svg`, `public/icons/ChatGPT Image*`, `public/icons/shortcut-*.png` | **Removed (~38.8 MB saved)**. Had zero code references and eliminated potential third-party/legacy filename ambiguity from deployments. |

---

## 7. Known Limitations & Security Disclosures

1. **Username Unique Constraint Trigger Hardening (`20261119000000`)**: Migration `20260801094541` enforces uniqueness on `public.profiles(username)`, while `20260804225441_create_profile_trigger.sql` defaults missing `raw_user_meta_data->>'username'` to `'Hunter'`. New additive migration `20261119000000_handle_new_user_username_conflict_and_guards.sql` resolves colliding usernames gracefully with a deterministic suffix from `NEW.id` once applied.
2. **Leaked Password Protection Setting**: Supabase's leaked-password check (HaveIBeenPwned integration) is controlled in **Supabase Dashboard → Authentication → Password Security**, not in SQL migrations, and must remain explicitly enabled by the project administrator.
3. **Password Length Consistency**: `src/views/Auth.tsx` accepts `minLength={6}` on sign-up for compatibility with Supabase default password minimums, whereas `src/views/ResetPassword.tsx` enforces `minLength={8}` (plus uppercase, lowercase, and numeric complexity). Consider aligning signup minimum length to 8+ characters alongside Supabase Auth policy settings in a future policy update.
4. **Live Migrations Pending Application**: Earlier project verification indicated that `20261114000000`, `20261114010000`, `20261114020000`, `20261119000000`, `20261119010000`, and `20261203000000` remain pending application on the target database. Applying all six migrations in order provisions `weekly_xp` / `best_streak`, creates `progression_events`, revokes direct client writes on `leaderboard`, `user_state`, and `workout_sessions`, hardens signup codename collisions, pins `search_path = ''`, enables `dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`, and `hide_my_leaderboard_entry`, and ensures Streak Shield daily rollover advances `lastActiveDate` cleanly. Live database state cannot be re-queried from this container without configured Supabase credentials.
5. **Subscription Readiness Architecture (Future Phase)**: `src/lib/entitlements.ts` introduces future-ready tier, lifecycle (`free`, `trialing`, `active`, `grace_period`, `past_due`, `canceled`, `expired`), and entitlement evaluation helpers (`CURRENT_RELEASE_ALL_FEATURES_OPEN = true`). No paywalls, billing SDKs, or unbacked database tables are active in this release; when paid tiers launch, provider webhooks (Stripe/LemonSqueezy) should verify signatures server-side and persist entitlements via Edge Functions / Postgres RLS before flipping open access.
6. **Container Verification Boundary**: Inside this container without a local `.git` repository, GitHub write credentials, or Supabase credentials, remote push to `asercr7777-pixel/stryven` (`main`), SQL migration application, and live PostgreSQL smoke tests of the anti-cheat triggers/RPCs remain unexecuted and must be run by the repository administrator.
7. **Streak Shield Daily-Rollover Fix**: Fixed in client (`src/lib/streak.ts` `reconcileDailyResetStreak` and `src/store/useStore.ts` `doDailyReset`) and staged in additive SQL migration `20261203000000_fix_streak_shield_rollover.sql` so consuming a Streak Shield on a 1-day gap (`diff === 2`) advances `lastActiveDate` to yesterday (`today - 1`), preventing same-day activity resets or double shield consumption. Pending live SQL deployment.

---

## 8. Final Hardening Changelog (`v2.1.0` → `v2.1.1`)

- **Cloud Reliability & Server Rejection Surfacing (`useStore.ts`, `App.tsx`, `Settings.tsx`)**: Prevented `globalCloudLoaded` from incorrectly marking true after a `user_state`/`workout_sessions` read failure, added `cloudError` + `retryCloudLoad()` with UI retry controls, and added visible user toasts when server RPC validation rolls back an action or rejects a duplicate Hunter codename (`23505`).
- **Quest Cap & Claim State Integrity (`useStore.ts`, `Missions.tsx`, `Challenges.tsx`, `Profile.tsx`)**: Enforced `MAX_MAIN_TASKS = 20` and `MAX_CUSTOM_TASKS = 15` on creation matching server SQL constraints, converted reward claim helpers to return accurate booleans before showing confirmation toasts, and aligned `collections.ts` rank badge copy with `The System Overlord`.
- **Training Timer & Reset Parity (`SixDayWorkout.tsx`, `useStore.ts`, `Settings.tsx`)**: Replaced wall-clock drift gaps with `computeElapsedSeconds` + `visibilitychange` recalculation, clamped session durations to `MAX_WORKOUT_SESSION_SECONDS` (`14400`s) matching backend validation, and ensured `resetAll()` clears local session history while keeping the 6-day training split template intact.
- **Password Recovery & PWA Hardening (`App.tsx`, `ResetPassword.tsx`, `sw.js`, `usePWA.ts`)**: Added `<ToastContainer />` and inline feedback banners to `ResetPassword` (supporting both `?reset=1` and `?view=reset-password`), bumped Service Worker to `v2.1.1` with safe offline fallbacks, and added `visibilitychange` SW update checks.
- **Signup Trigger Collision Resilience & Subscription Readiness (`20261119000000`, `src/lib/entitlements.ts`)**: Added idempotent SQL trigger hardening for `profiles_username_unique_key` collisions and pure, tested subscription entitlement scaffolding keeping 100% of current features open.
