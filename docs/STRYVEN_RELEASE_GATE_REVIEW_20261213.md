# STRYVEN Release Gate Review — 13 December 2026

## Current production evidence

- Repository: `asercr7777-pixel/stryven`, `main`.
- Latest application/test commit reviewed: `3fa37e6f3ed6949900978adc9ac4c55a183ad004`; later `main` commits in this audit window update documentation only.
- Production alias: https://stryven.vercel.app.
- Latest verified application deployment: `READY`, built from commit `3fa37e6f3ed6949900978adc9ac4c55a183ad004`, serving `stryven.vercel.app`.
- GitHub Actions quality gate for commit `3fa37e6f3ed6949900978adc9ac4c55a183ad004`: success.
- Vercel runtime errors in the checked 24-hour window: none.

This review uses source, database catalog/permission checks, authenticated rollback-only SQL probes, and public Landing/Auth browser screenshots. It is not a substitute for a real signed-in user session.

## Confirmed healthy

- `App.tsx` renders the Aegis workspace shell; active navigation contains Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and Settings.
- Settings has seven separate categories: Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, and Data & Account.
- Landing and Auth/Create Account were visually reviewed on desktop (1280×800) and narrow mobile (~430px). No visible horizontal overflow was observed in the captured states.
- No Google sign-in action is present in the active Auth view.
- Study v3 tables, owner RLS policies, timestamp triggers, and Realtime publication entries exist. Study and Training RPC write paths passed authenticated rollback-only probes.
- Main Quests are unlimited in count; the daily awarded-XP cap remains 10,000.
- Streak Shield one-day-gap rollover preserves streak continuity, uses one shield, and advances `lastActiveDate`.
- The leaderboard has no direct authenticated INSERT/UPDATE/DELETE grant; its owner hide/sync paths remain available through SECURITY DEFINER RPCs.
- Signup username normalization/collision handling is installed.
- Supabase migration ledger: 98 records; repository: 49 migration files; no local-only pending migration versions; 49 already-applied historical versions have no original SQL file in the current repository.
- Snapshot row counts match current row counts for the original data tables.
- Automated quality: 98 tests, TypeScript, ESLint, Vite production build, and `npm audit --omit=dev --audit-level=high` (0 vulnerabilities) all pass locally; GitHub Actions quality gate is successful and Vercel deployment is READY.

## Security and configuration warnings

1. Leaked Password Protection is disabled in Supabase Auth. It is an Auth project setting, not a database SQL change; enable it through Supabase Auth settings when approved by the project owner.
2. `pg_net` is installed in the `public` schema. Do not move it until dependencies are reviewed.
3. Seven authenticated SECURITY DEFINER functions remain: four active application RPCs and three clan RLS helpers still referenced by policies. None are executable by `anon`; caller/manager checks were reviewed. Do not blanket-revoke these because the app and RLS depend on them.
4. A complete historical Git-object secret scan and external-secret-store audit were not performed. Current tracked-tree and Vercel environment metadata checks found no high-risk hardcoded secret value or service-role key.

## Legacy code and cleanup decision

- Four retired UI modules were removed after import checks.
- The public progression RPC blocks the four retired Story/Challenge actions while forwarding supported operations to a private, non-client-executable internal dispatcher. Rollback-only SQL probes confirmed retired-action rejection and supported Study/Training behavior.
- The static import graph has 95 runtime-reachable modules among 109 TS/TSX/JS/CSS source files. Remaining entries are tests, the unit-tested entitlement helper reserved for the deferred subscription phase, and the Vite type declaration.
- Legacy Story/Challenge/Dungeon data definitions still have compatibility references in the persisted state/server progression model. Their removal requires a separate state migration; do not bulk-delete them now.

## Remaining release gate

1. Perform a real two-device test with the same account: Study subject/task/session sync, Training history sync, and matching progression/profile values.
2. Screenshot-review the signed-in Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and all seven Settings categories at desktop/mobile breakpoints.
3. Enable Leaked Password Protection through Supabase Auth.
4. Review `pg_net` placement and the 49 remote-only migration-history records; do not invent historical SQL or change already-applied history rows to manufacture file parity.
5. Run a final release review after the above; no further bulk UI rewrite or broad database reset is needed.

## Verdict

**PRODUCTION DEPLOYMENT: READY**

STRYVEN's current main branch and production deployment are stable by the checks performed. Core recovery is complete; full release certification remains conditional on authenticated two-device and signed-in visual checks, plus the remaining Supabase configuration warnings.


## Final follow-up — 13 December 2026

The final follow-up fixes are recorded in STRYVEN_RECOVERY_AUDIT_20261213.md.

- Latest main: ce01e670c462a4b7835edc93faeb7d1f0c45f0dc; quality gate successful; production deployment READY.
- Study sync now retains rejected writes and exposes a persistent error instead of silently discarding the local change.
- Anonymous write grants were removed from all current public tables; RLS remains enabled and public SELECT is preserved. PostgreSQL-role default privileges were hardened and verified.
- Migration history now contains 100 applied versions and 51 local migration files, with no local-only pending versions. The 49 remote-only entries are historical and must not be fabricated or removed.
- Supabase organization plan is Free, so leaked-password protection is not available without upgrading to Pro or above. pg_net is non-relocatable and remains untouched.
- The only remaining certification blockers are a real signed-in two-device sync test and signed-in visual review across all authenticated modules and Settings. No account credentials or user data were accessed to simulate those tests.

**Updated verdict:** production-ready by automated/code/database checks; final 10/10 certification remains conditional on the signed-in manual checks and the plan-gated Auth setting.
