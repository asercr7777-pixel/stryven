# STRYVEN Release Gate Review — 2026-12-13

## Scope and evidence

This review uses the current `main` tree at commit `e96d83dc873e3c91f0a2fd555d26819b7852cf39`, the live Supabase catalog for project `qpjnxqrkyrfhxvadvhmv`, and the production Vercel alias `stryven.vercel.app`.

This is a source/database review, not a substitute for authenticated end-to-end browser testing.

## Confirmed healthy

- Production alias `stryven.vercel.app` points to READY deployment `dpl_8aLqQ5dQHmQ8eDKuVXvwMqexEKdE`, built from the current `main` commit above.
- The live app shell responds HTTP 200 and serves the STRYVEN 2.9.2 entry document.
- The source version and service-worker cache namespace both identify 2.9.2.
- All 34 public tables currently have Row Level Security enabled.
- The live `leaderboard` table contains the extended fields used by the client: `weekly_xp`, `week_key`, and `best_streak`.
- The `leaderboard` RLS policies restrict INSERT/UPDATE/DELETE to the signed-in row owner; SELECT is available to authenticated users.
- The inspected SECURITY DEFINER functions are not executable by the `anon` role. Authenticated execution is intentionally required by app RPCs and clan operations; the reviewed functions use caller identity/ownership or manager checks. Trigger/internal functions are not executable by authenticated users.
- `.env.example` contains placeholders only. No tracked `.env` file is present in the current tree. This does not prove that no secret was ever committed in repository history or exposed outside this branch.
- The Auth component uses email/password sign-in and sign-up; no Google OAuth sign-in action is present in that component.

## Security items still open

1. Supabase Leaked Password Protection is disabled. Enable it in **Authentication → Attack Protection → Leaked Password Protection** in the Supabase Dashboard. The connected database SQL interface does not expose this Auth setting.
2. Supabase reports 23 SECURITY DEFINER functions callable by authenticated users. These are not anonymously callable. The warning is not a reason to revoke all 23: app progression, preferences, leaderboard sync, workout, and clan actions rely on authenticated RPC execution. Continue reviewing each function's identity/ownership checks before changing grants or execution mode.
3. The current-branch secret check is limited to the tracked tree and the placeholder example file. Git history and external copies require a separate secret-scanning review; rotate any credential if a real secret is ever found.

## Legacy data and cleanup decision

The Story/Challenge/Dungeon UI is not part of the current navigation, but its data modules are **not safe to delete yet**. `src/store/useStore.ts` still imports `ALL_CHAPTERS`, `DUNGEONS`, `SECRET_DUNGEONS`, `BOSS_DUNGEON`, `BOSS_CHALLENGES`, chest, battle-pass, and milestone data. The persisted state model and server-authoritative RPC also retain legacy progression keys/actions. Removing these files without a staged state/schema migration risks breaking existing users' saved state or cloud hydration.

Therefore this review deliberately does not delete those files. A safe cleanup needs:
- a complete import/reference map for all legacy data and state keys;
- a migration that preserves or safely archives existing account data;
- removal of obsolete client actions and server branches only after compatibility checks;
- tests proving old accounts still hydrate without data loss.

## Leaderboard status

The database columns and authenticated RLS policy are present. The client has a fallback query path for PostgREST/schema errors. A schema-cache reload was requested during the previous repair, but no authenticated production request from a real user session was available in this review. Do not claim the user's live leaderboard is fixed until a signed-in request succeeds and the extended fields render.

## Rank rewards and cross-device sync

- Rank-reward claim logic exists in the client store and dispatch RPC path, but a real authenticated claim-and-reload test has not been performed.
- Workout plan cloud/local merge logic has unit coverage, but a same-account phone-to-laptop round trip has not been observed.
- Study cloud persistence and Profile integration are present in source, but a cross-device session round trip still needs authenticated verification.

## Product/design release gate

The current source has a coherent shared visual system, lazy-loaded modules, public landing/auth screens, and reduced-motion support. It is **not yet a verified full AAA structural redesign**. The existing page compositions still need a module-by-module redesign and visual QA at 360, 390, 768, 1024, and 1440 CSS-pixel widths. The current commit's visual-system CSS work must not be described as a complete rebuild.

## Required final verification

1. Enable Leaked Password Protection in Supabase Auth.
2. Sign in to the same STRYVEN account on phone and laptop; complete one harmless Study or preference update on each device and confirm both directions of sync.
3. In that account, verify leaderboard load, visibility toggle, and rank sync.
4. Claim one legitimately unlocked rank reward, reload, and verify it remains claimed and the reward is equipped/available as designed.
5. Complete browser QA of Landing, Auth, Dashboard, Quests, Training, Study, Leaderboard, Profile, and all seven Settings categories at the five widths above.
6. After the structural redesign is implemented, rerun CI and verify the production alias points to that exact passing commit.

## Verdict

The production foundation, RLS coverage, leaderboard schema, and core CI pipeline are in place. Security configuration, authenticated real-world sync/reward checks, and the full structural AAA redesign remain release gates. This review does not certify STRYVEN as 10/10 or release-complete.
