# STRYVEN — Hosting & Backend Transfer Readiness

**Snapshot date:** 2026-12-26  
**Source release:** 2.9.4  
**Source repository:** `asercr7777-pixel/stryven`  
**Production host:** `https://stryven.vercel.app`

This document is a transfer checklist, not a migration that has already been performed. Keep the current production deployment and Supabase project active until the replacement has been tested and the cutover is explicitly approved.

## 1. Choose the migration scope first

### A. Move hosting only (recommended when changing the web host)

Move the Vite static frontend to the new host while keeping the existing Supabase project. Existing users, passwords, profiles, XP, quests, training history, study sessions, rules, and cloud records remain in the existing database. The new deployment needs the same two public client settings listed below.

### B. Move hosting and Supabase

This is a separate, higher-risk migration. It requires a controlled database schema and data transfer, Auth users and identity-provider configuration, Storage objects and policies, RPC functions, triggers, RLS policies, extension setup, and migration-history reconciliation. A migration SQL folder alone does **not** contain production user data, password credentials, or Storage object bytes. Never reset the old project or replay all historical migrations blindly.

## 2. Frontend build contract

- Framework: Vite + React 18 + TypeScript + Tailwind CSS 4.
- Build command: `npm ci && npm run build`.
- Static output directory: `dist/`.
- Runtime/build Node version: **24.x** (Vercel project and GitHub Quality Gate aligned).
- Client routing: query-string routes such as `/?view=dashboard`; every application route must fall back to `/index.html`.
- PWA: preserve `public/manifest.json`, `public/sw.js`, icons, and precache behavior. Serve the service worker from the site root and avoid caching `index.html`, `sw.js`, or the precache manifest as immutable assets.
- Preserve the response security headers and CSP in `vercel.json`, adapting syntax to the new host without weakening the policy.
- The repo's `.env.example` contains placeholders only. Do not commit a real `.env` file.

## 3. Environment variables

Configure these for the production build on the new host:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

These are the browser-facing Supabase project URL and publishable/legacy anon client key. **Never put a Supabase service-role key, database password, or other server secret into a `VITE_*` variable or browser bundle.** Do not copy encrypted values from the hosting provider as though they were plaintext configuration; retrieve the approved public values from the Supabase project's API settings.

## 4. Supabase configuration that must be preserved

- Existing production project remains the source of truth unless a full backend migration is separately approved.
- Keep PostgreSQL schema, migration ledger, RLS policies, RPCs, triggers, Auth settings, Storage buckets/policies, and the `pg_net` extension in the `extensions` schema.
- Latest recorded production migration at this snapshot: `20261226155858_move_pg_net_to_extensions_schema`.
- Confirm all 39 current `public` tables still have RLS enabled before and after any backend migration.
- Review the 10 user-callable `SECURITY DEFINER` RPC warnings and their ownership checks; do not blanket-revoke authenticated execution because application features depend on them.
- Supabase leaked-password protection is currently not enabled on the Free plan. The signup UI now enforces 12+ characters, lowercase, uppercase, number, and symbol, but this does not replace the server-side Auth password policy or breached-password screening.

Before changing domains, update Supabase Auth's Site URL and redirect allow-list to include the new production origin and required auth/reset callback routes. Verify email confirmation and password recovery end-to-end on the replacement before cutover.

## 5. Safe transfer sequence

1. Freeze feature changes and record the exact source commit; keep the old production URL live.
2. Create a verified, encrypted backup of database data and separately inventory/export Storage objects if the backend is moving. Test restoration into a non-production target before any cutover.
3. Create the new host project from the same reviewed Git commit. Set Node 24.x, `npm ci`, `npm run build`, and output `dist`.
4. Configure only the public Supabase environment variables when retaining the current backend. Add any new server-only secrets only to server runtime configuration, never the frontend.
5. Recreate SPA rewrites, CSP/security headers, cache rules, HTTPS, and PWA/service-worker root scope.
6. If the Supabase project/domain changes, update Auth Site URL, redirect URLs, email templates, Storage/CORS settings, and any allowed origins before user testing.
7. Test signup, existing-user login, logout/account switching, password recovery, all eight workspace views, quest completion, Training, Study, THE RULES, leaderboard privacy, settings, offline reload, queued sync, and two-device convergence.
8. Verify the new deployment's production URL, TLS, runtime/build logs, SEO canonical/robots/sitemap, and mobile layout.
9. Only after explicit approval, switch the production domain/DNS. Keep the old Vercel deployment and old Supabase project intact through the rollback window.
10. After successful cutover and a deliberate retention decision, revoke obsolete credentials and retire old resources.

## 6. Cutover acceptance criteria

- No user data loss and no account/password reset requirement caused by the migration.
- Existing accounts can sign in and recover passwords.
- RLS and ownership isolation are preserved; no production table is exposed without its intended policy.
- All 8 app views pass online and offline checks.
- A queued offline operation synchronizes exactly once after reconnection.
- The service worker updates correctly and does not leave users on stale assets.
- Production build, TypeScript, ESLint, dependency audit, unit/security tests, and browser smoke tests all pass.
- Rollback to the original deployment and backend remains possible.

**Not yet transferred:** production domain/DNS, Supabase Auth configuration for a new origin, any database/Auth/Storage data, and the Google Search Console property. No replacement host or backend has been selected in this snapshot.
