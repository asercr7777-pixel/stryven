# STRYVEN

**STRYVEN** (`v2.1.1`) is a dark RPG-inspired personal operating system Progressive Web App (PWA). It turns user-confirmed daily quests, structured six-day physical training, challenge milestones, and daily consistency streaks into measurable XP, rank progression across 20 Hunter ranks, and optional global leaderboard standings.

---

## Core Architecture

### Public Experience
- **Landing Page** (`/`) — Public product introduction covering the STRYVEN loop, 8 interactive module previews, 20-rank progression ladder, streak system rules, security/privacy stance, and FAQ before registration.
- **Authentication & Recovery** (`?view=auth`, `?view=reset-password`) — Email/password login and signup, optional Google OAuth, password recovery flow, and offline local-mode fallback when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are not configured.

### Authenticated Workspace (8 Modules)
1. **Dashboard** (`?view=dashboard`) — Hunter identity & Rank Badge hero, XpBar & Daily XP Cap meter, Quick Actions, 4 KPI metrics, Rotating Daily Hunter Principle quote, Today's Mission Board, Training Chamber summary, 7/14/30-day Recharts progress curve, Attribute Summary, Active Challenges, Latest Logs, and Daily Summary footer.
2. **Quests** (`?view=quests` / alias `missions`) — Core Main Quests (up to 20) and personal Extra Quests (up to 15) with `0`–`200` XP cap integrity, status filtering (`All` / `Pending` / `Completed`), and quest edit modal.
3. **Training** (`?view=workout` / alias `training`) — Customizable Six-Day split (`Day 1`–`Day 6`, `Stretching` / `Main Training` / `Plyometric` sections), set/rep logging, rest countdown timer, live workout clock (`30s` minimum for `150 XP` daily training reward), and persistent session history.
4. **Evolution** (`?view=evolution` / aliases `analytics`, `progress`) — 4-tab progression hub: Analytics (4 Recharts activity charts + Daily Log Inspector & Notes), Attributes (5 tracked metrics + 3 unmeasured metrics marked `Not tracked`), Skill Tree (6 branches, 18 deterministic nodes), and Timeline (28-day consistency calendar, rank ladder, chronological history).
5. **Challenges** (`?view=challenges`) — Claimable Daily Challenges, Weekly Challenges, multi-stage Boss Challenges, and Milestone Honors backed by verified activity.
6. **Leaderboard** (`?view=leaderboard` / aliases `ranks`, `rankings`) — Global Hunter Standings (`All-Time`, `Weekly`, `Streaks`) with manual `Sync My Rank`, `Hide Me` / `Show Me` opt-out privacy controls, and row-level ownership enforcement.
7. **Hunter Profile** (`?view=profile`) — Hunter identity banner & custom portrait upload, key progression metrics, claimable Rank Rewards, earned Titles/Frames/Auras loadout, attribute summary, recent daily records, and earned badges.
8. **Settings** (`?view=settings`) — 8 Obsidian Console theme presets, custom backdrop/image/video engine tuning, Hunter codename & personalization, cloud sync & password recovery, privacy toggle, SFX & routine reminders, accessibility toggles (Reduced Motion, High Contrast, Compact Density), PWA installation/cache controls, and progression reset.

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
- **Migration History Warning**: The connected production Supabase instance contains historical applied migrations whose original SQL files predate this snapshot (`supabase/migrations/`). **Do not** run a blanket `supabase db push` or use this repo to bootstrap a brand-new database without reconciling schema history. Review and apply the newer pending additive migrations (`20261114000000_leaderboard_weekly_and_streak_integrity.sql`, `20261114010000_leaderboard_and_state_integrity_hardening.sql`, `20261114020000_server_authoritative_user_state_anticheat.sql`, `20261119000000_handle_new_user_username_conflict_and_guards.sql`, `20261119010000_security_blocker_remediation.sql`, and `20261203000000_fix_streak_shield_rollover.sql`) deliberately via the Supabase SQL Editor or targeted migration workflow, and inspect [`docs/MIGRATION_PROPOSALS.md`](./docs/MIGRATION_PROPOSALS.md) before provisioning training-split tables.

For complete deployment, licensing, asset provenance, security disclosures, and audit/redesign readiness documentation, see:
- [`docs/COMMERCIAL_READINESS.md`](./docs/COMMERCIAL_READINESS.md)
- [`docs/MIGRATION_PROPOSALS.md`](./docs/MIGRATION_PROPOSALS.md)
- [`docs/STRYVEN_COMPLETE_AUDIT.md`](./docs/STRYVEN_COMPLETE_AUDIT.md)
- [`docs/STRYVEN_REDESIGN_READINESS.md`](./docs/STRYVEN_REDESIGN_READINESS.md)
- [`docs/STRYVEN_HANDOFF.md`](./docs/STRYVEN_HANDOFF.md)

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
