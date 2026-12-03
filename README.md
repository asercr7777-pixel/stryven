# STRYVEN

**STRYVEN** (`v2.1.0`) is a dark RPG-inspired personal operating system Progressive Web App (PWA). It turns user-confirmed daily quests, structured six-day physical training, challenge milestones, and daily consistency streaks into measurable XP, rank progression across 20 Hunter ranks, and optional global leaderboard standings.

---

## Core Architecture

### Public Experience
- **Landing Page** (`/`) — Public product introduction covering the STRYVEN loop, 8 interactive module previews, 20-rank progression ladder, streak system rules, security/privacy stance, and FAQ before registration.
- **Authentication & Recovery** (`?view=auth`, `?view=reset-password`) — Email/password login and signup, optional Google OAuth, password recovery flow, and offline local-mode fallback when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are not configured.

### Authenticated Workspace (8 Modules)
1. **Dashboard** (`dashboard`) — Current rank and XP ring, Quick Actions, daily Quest Summary, next Workout Preview, Today's Consistency progress, Rotating Daily Quote, and Attribute Readiness bars.
2. **Quests** (`quests`) — Core system quests, customizable personal quests with tags/notes/schedules/XP rewards (with daily XP gain cap integrity), and category filtering.
3. **Training** (`training`) — Six-Day Push/Pull/Legs split (`Monday`–`Saturday`, `Sunday` recovery), custom exercises, per-session timer, set logging, and persistent workout history.
4. **Evolution** (`evolution`) — 4-tab progression hub: Analytics (Recharts activity & discipline charts), Attributes (5 derived attributes), Skill Tree (unlockable Hunter skills), and Streak Timeline (28-day active consistency calendar).
5. **Challenges** (`challenges`) — Claimable Daily Challenges, Weekly Challenges, and lifetime Milestones derived from verified activity.
6. **Leaderboard** (`leaderboard`) — Global Hunter Standings (`All-Time XP`, `Weekly XP`, `Streaks`) with manual `Sync My Rank`, `Hide Me` / `Show Me` opt-out privacy controls, and row-level ownership enforcement.
7. **Hunter Profile** (`profile`) — Hunter dossier, custom banner & identity styling, key progression metrics, active streak, and top achievements.
8. **Settings** (`settings`) — Theme presets, ambient background upload/tuning, notification toggles, privacy controls, accessibility options (Reduced Motion, High Contrast, Compact Mode), PWA installation, and progression reset.

---

## Tech Stack

- **Frontend**: React 18, TypeScript 5.6, Vite 7, Tailwind CSS 4 + modular theme CSS (`src/theme.css`, `src/index.css`)
- **Charts & Icons**: Recharts 3, Lucide React
- **Backend / Persistence**: Supabase Auth, PostgreSQL (RLS-enforced), Supabase Storage (`backgrounds` private bucket with signed URLs)
- **PWA**: Web App Manifest (`public/manifest.json`), Service Worker (`public/sw.js` `v2.1.1`), cross-platform install guidance (`usePWA`)

---

## Local Development

Requirements: **Node.js 20+** and **npm**.

```bash
npm ci
npm run dev
```

### Verification & Build Scripts

```bash
# Pure-logic & anti-cheat verification tests (progression, streaks, leaderboard, quotes, anticheat, entitlements)
npx --yes tsx --test src/lib/progression.test.ts src/lib/streak.test.ts src/lib/leaderboard.test.ts src/lib/quotes.test.ts src/lib/anticheat.test.ts src/lib/entitlements.test.ts

# Static checks and production bundle
npm run typecheck
npm run lint
npm run build
npm run preview
```

---

## Environment & Supabase Setup

Copy `.env.example` to `.env` and populate your Supabase project's **public** credentials:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Security & deployment notes:
- **Never** expose `SUPABASE_SERVICE_ROLE_KEY` or server secrets in `VITE_*` variables or client bundles.
- In Supabase Dashboard → **Authentication → Password Security**, enable **Leaked Password Protection**.
- **Migration History Warning**: The connected production Supabase instance contains historical applied migrations whose original SQL files predate this snapshot (`supabase/migrations/`). **Do not** run a blanket `supabase db push` or use this repo to bootstrap a brand-new database without reconciling schema history. Review and apply newer additive migrations (`20261114000000_leaderboard_weekly_and_streak_integrity.sql`, `20261114010000_leaderboard_and_state_integrity_hardening.sql`, `20261114020000_server_authoritative_user_state_anticheat.sql`, `20261119000000_handle_new_user_username_conflict_and_guards.sql`, and `20261119010000_security_blocker_remediation.sql`) deliberately via the Supabase SQL Editor or targeted migration workflow.

For complete deployment, licensing, asset provenance, security disclosures, and release freeze details, see [`docs/COMMERCIAL_READINESS.md`](./docs/COMMERCIAL_READINESS.md).

---

## Deployment (Vercel / Static Host)

- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **SPA Routing**: Handled via `public/_redirects` and query-parameter navigation (`?view=...`).

---

## Project Conventions

- Keep production changes on `main` unless explicitly directed otherwise.
- Preserve existing user data, Supabase Auth flows, and PostgreSQL RLS policies.
- Progression metrics (`XP`, `streak`, `leaderboard`, `milestones`) are calculated deterministically from recorded user actions without fabricated telemetry or placeholder metrics.
