# STRYVEN

**STRYVEN 2.9.4** is a dark, RPG-inspired personal operating system PWA for building consistent routines through quests, training, focused Study sessions, personal rules, measurable progression, and Hunter identity.

## Active product surfaces

### Public
- **Landing page** — product explanation, module previews, progression overview, and FAQ.
- **Authentication** — email/password sign-in, account creation, and password recovery.
- **Password reset** — secure password update from a recovery link.

### Signed-in workspace
1. **Dashboard** — progression overview, daily quests, activity, training, and Study summaries.
2. **Quests** — Main Quests and completion history.
3. **THE RULES** — seven personal elements and user-defined rules, with an independent completion history.
4. **Training** — six-day workout split, exercise/set logging, session timers, and workout history.
5. **Study** — focus timer, subjects, daily/weekly goals, analytics, and session history.
6. **Leaderboard** — all-time, weekly, and streak standings with visibility controls.
7. **Hunter Profile** — 20-rank progression, rank rewards, identity, and Study metrics.
8. **Settings** — Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, and Data & Account.

Evolution, Challenges, Extra Quests, Google sign-in, and the old Story Mode experience are not active product modules. Historical database structures and compatibility code may remain until separately audited; their presence does not mean those features are available in the UI.

## Stack

- React 18, TypeScript, Vite 7, Tailwind CSS 4
- Supabase Auth, PostgreSQL, Row Level Security, RPC-based progression and cloud persistence
- PWA manifest and service worker
- Lucide React

## Local development

Requires Node.js 24.x and npm.

```bash
npm ci
npm run dev
```

## Quality checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The test suite covers progression, security boundaries, streaks, leaderboard behavior, Study, training navigation, and release integrity.

## Environment

Create a local `.env` file with the public Supabase client configuration:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Never expose a Supabase service-role key or other server secret in a `VITE_*` variable or client bundle.

## Database safety

- Apply and verify migrations deliberately against the intended Supabase project.
- Preserve existing user data, Auth flows, RLS policies, and server-authoritative progression RPC contracts.
- Do not run a blanket database reset or blindly replay historical migrations against production.
- Enable leaked-password protection when supported by the active Supabase plan; document plan limitations rather than assuming the setting is available.
- Review current security and performance advisors before changing function grants, extensions, or indexes.

## Deployment

- Hosting: Vercel
- Build command: `npm run build`
- Output directory: `dist`
- Client navigation uses query parameters such as `?view=dashboard`.

## Project conventions

- Production work targets `main`.
- Do not introduce placeholder metrics or fabricated activity.
- Progression, XP, rank, streak, and leaderboard values must remain server-authoritative in cloud mode.
- Treat local-only fallback behavior as a distinct mode and never silently present it as cloud-synced.
