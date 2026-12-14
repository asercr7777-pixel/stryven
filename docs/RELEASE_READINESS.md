# STRYVEN Release Readiness

Audit date: 2026-12-14  
Production URL: https://stryven.vercel.app  
Repository branch: `main`

## Verified in the current release

- Production deployment is `READY` and the production URL responds with HTTP 200.
- The GitHub quality workflow passed dependency audit, unit/security regression tests, TypeScript typecheck, lint, and production build.
- The active application navigation contains exactly seven workspaces: Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and Settings.
- The public views do not reference the retired Evolution, Story Mode, Extra Quests, or Challenges modules.
- The default Void theme, PWA manifest colors, service-worker cache version, and new Hunter profile defaults use the blue-black identity.
- Study v3 tables and workout session storage exist. Study session writes use a per-user local ID and a unique index for idempotency.
- All 36 public tables have RLS enabled.
- No critical Supabase advisor issues were reported.
- The sync queue no longer truncates at 200 entries. Regression tests cover 250 queued operations and verify that browser storage quota failures are surfaced as a sync error rather than silently ignored.
- The clan RLS helper functions now use an empty search path and schema-qualified references.

## Remaining release blockers / operator notes

### 1. Historical migration drift

The live Supabase project reports 104 applied migration versions. The repository currently contains 55 migration files. There are no repository migrations missing from the live migration history, but 49 historical remote migration versions have no matching SQL file in this repository.

This means the live database is current, but a clean database cannot yet be reconstructed reliably from the repository alone. Do not run `supabase db reset`, rebuild production from an empty database, or assume the migration directory is a complete schema history until the missing migrations are recovered or a reviewed baseline snapshot is produced.

### 2. Leaked-password protection

Supabase reports leaked-password protection as disabled. The current Supabase organization is on the Free plan; Supabase documents this feature as available on Pro and above. This cannot be enabled through the current project tools or plan. Revisit it if the organization upgrades.

### 3. Authenticated visual and cross-device acceptance

Automated checks and the production build passed, but this audit did not use an authenticated browser session to visually inspect every private workspace or perform a real two-device user journey. Before declaring 10/10, verify on a signed-in account:

- Complete a Main Quest on device A and confirm the XP/history appears on device B.
- Log a Study session on device A and confirm the same session remains visible after the date changes and appears on device B.
- Save a Training session and confirm it appears in the profile/history on device B.
- Inspect Dashboard, Quests, Training, Study, Leaderboard, Profile, and Settings at desktop and mobile widths.

## Safety constraints

- Do not overwrite existing users' profile colors or preferences as part of the default palette change.
- Do not delete legacy state fields or historical data merely because retired modules are no longer in navigation.
- Do not revoke authenticated execution from the core progression/preferences/leaderboard RPCs without replacing their security model; those functions are intentionally used by the application.
