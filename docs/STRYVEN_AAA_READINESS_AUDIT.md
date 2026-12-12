# STRYVEN — AAA Readiness Audit
**Audit date:** 12 December 2026  
**Repository:** `asercr7777-pixel/stryven` / `main`  
**Production:** `https://stryven.vercel.app`  
**Audited release candidate:** 2.9.1 (rank reward confirmation + cloud-backed Hunter Profile Study analytics)

## Executive verdict

**Current readiness: 7.2/10 — not AAA yet.** This is a provisional engineering/product audit based on source review, Supabase schema/RLS inspection, production request logs, production build verification, and desktop/mobile public-page checks. Authenticated visual QA and real two-device sync verification remain open. The 2.8.x/2.9.x design foundation updates shared page headers, navigation, route motion, and Auth mobile composition; it is still a foundation, not a completed full visual rebuild.

The product has a meaningful feature set and a protected server-authoritative progression model, but two user-facing reliability defects were found. Both have targeted code fixes carried forward into the 2.9.1 Production release; the cross-device behavior still requires a real laptop-to-phone verification before it can be marked closed.

## Confirmed production defects

### 1. Quests — misleading completion error
**Severity:** High UX / progression reliability  
**Root cause:** The server deliberately limits non-canonical (custom-created) Main Quest completions to **13 per day or 600 base XP per day**. The frontend previously showed a generic “Action not saved” response, even when the server was enforcing this anti-abuse budget. It also showed the optimistic success toast before the server confirmed the action.

**Evidence:** Supabase production logs recorded six HTTP 403 calls to `dispatch_stryven_action` on 12 Dec 2026. The corresponding Postgres error was `Daily non-canonical main quest XP budget reached` (SQLSTATE 42501). The account's daily progression events showed 13 non-canonical Main Quest events totalling 270 base XP, confirming the count limit—not a database outage—was reached.

**Fix carried into 2.9.1:** The action dispatcher now identifies this exact server response and explains the daily custom Main Quest limit. Main Quest success feedback and confetti are shown only after the server confirms the action. Pending quest configuration must also save successfully before completion is dispatched.

**Not changed:** Server anti-cheat limits, canonical quest rewards, XP math, or progression RPC contracts.

### 2. Training — stale local plan prevented cloud restore
**Severity:** Critical for cross-device continuity  
**Root cause:** `SixDayWorkout.tsx` skipped cloud restoration whenever a local plan already existed or the local owner marker matched the signed-in user. A phone with an older local cache could therefore keep showing an outdated plan instead of reading the newer cloud plan.

**Evidence:** Production logs show successful `workout_plans` upserts (HTTP 200) from desktop and Android browsers. The client restore code contained early returns before the cloud read, matching the reported symptom.

**Fix carried into 2.9.1:** The client now loads the cloud plan on authenticated startup, compares cloud `updated_at` with a local edit timestamp, chooses the newest safe copy, preserves newer unsynced local edits, and refuses to overwrite cloud data when the restore request fails. Cloud save failures now produce a visible message. A pure freshness-selection helper and unit tests were added.

**Verification still required:** Open the same account on laptop and phone, edit a day on one device, refresh the other, and confirm the same exercise list appears. This real two-device check has not yet been performed by the user.

## Database and security review

- `user_state` has RLS enabled with authenticated own-row SELECT policy; direct client writes are not granted by the current security posture.
- `workout_plans`, `workout_days`, and `workout_exercises` have RLS enabled with owner-scoped read/insert/update/delete policies.
- Progression is handled through `dispatch_stryven_action`; the app does not need a new database migration for the two fixes in this release.
- No broad permission grants, RLS bypasses, or changes to server-authoritative XP/rank rules were made.
- This audit did not perform a complete SECURITY DEFINER function-by-function review or a full secret-rotation audit. Those remain separate release gates.

## Module-by-module source review

| Area | Current assessment | Main AAA work still needed |
|---|---|---|
| Landing / product explanation | Feature-rich, long-form public page with rank explorer and live preview components | Rebuild narrative hierarchy, stronger product demonstration, clearer CTA sequence, responsive visual QA |
| Authentication | Split-screen layout and accessible auth controls are present | Distinct signup/login states, clearer validation/loading/error states, polished mobile composition |
| App shell / navigation | Desktop sidebar, mobile navigation, top bar, route stage exist | Rework hierarchy, active-route motion, mobile ergonomics, keyboard/focus audit |
| Dashboard | Large command overview with mission, weekly, study and training panels | Reduce density, prioritize one clear daily action, strengthen information hierarchy |
| Quests | Main quest board, filtering, add/edit/delete and reorder flows exist | Surface daily custom quest limits before users hit them; verify all success/error states |
| Training | Six-day plans, exercise editing, timer, session history and cloud plan persistence exist | Verify sync on real devices, conflict behavior, exercise editing flows and mobile density |
| Study | Timer, subjects, goals, session history and analytics are composed from real components | Verify end-to-end session persistence and cross-device behavior; improve focus-mode visual hierarchy |
| Leaderboard | Remote data loading, rank display and empty/loading states exist | Verify every leaderboard period against production data and eliminate stale migration warnings |
| Hunter Profile | Rank roadmap, study metrics, loadout, records and badges are present | Verify rank reward claimability and data consistency against progression state |
| Settings | Seven-category navigation and responsive layout exist | Test all seven categories, eliminate overlap, verify save feedback and reduced-motion/accessibility behavior |

## Design-system findings

- The source currently relies heavily on utility-class compositions and a global stylesheet with broad selectors and `!important` overrides.
- Many surfaces still share similar card treatments; module identity and page-level hierarchy need more than another color/spacing pass.
- The current shell is functional, but AAA requires a deliberate design system: consistent spacing/type scales, clearer page-specific layouts, purposeful motion, empty/loading/error states, and mobile-first interaction patterns.
- Keep animation lightweight: STRYVEN must remain responsive on low-power devices. Avoid heavy 3D/WebGL and large animation dependencies.
- Honor all eight existing themes and reduced-motion preferences.

## Provisional scorecard

| Dimension | Score | Notes |
|---|---:|---|
| Core feature coverage | 7.5/10 | Broad module coverage and real data-backed workflows |
| Data reliability | 5.5/10 before 2.9.1 fixes | Two confirmed defects; cross-device regression still pending |
| Backend security posture | 8/10 | RLS and server-authoritative progression observed; full function audit remains |
| UX feedback / error handling | 5.5/10 before 2.6.3 fixes | Quest cap was hidden behind generic error; targeted correction added |
| Design-system consistency | 6/10 | Coherent visual language but over-reliance on shared panels/global overrides |
| Responsive readiness | 6.5/10 provisional | Responsive structures exist; device-by-device visual QA is still required |
| Performance suitability | 7.5/10 provisional | Lightweight React/Tailwind stack; continue avoiding heavy effects |

**Overall provisional readiness: 7.2/10.** The site must not be labelled AAA until the new sync tests pass, the two-device workflow is verified, and every public/authenticated screen passes visual and interaction QA.

## Release validation status

- Production deployment for commit `3c878235c708bf7665b116f47ce905f421061950`: Vercel state **READY**.
- GitHub Actions run `49010368214` for code commit `c9fb05d`: **success** — 81/81 tests, dependency security audit, typecheck, lint and production build all passed.
- Vercel production deployment for `c9fb05d`: **READY**. Version/cache metadata was then advanced to 2.7.0; the follow-up deployment and CI run are separate checks.
- Public Landing/Auth responsive checks were performed on desktop/mobile; authenticated module screenshots still require an active signed-in browser session.

## AAA completion gates

1. Confirm current release CI passes tests, typecheck, lint and production build.
2. Verify laptop → phone and phone → laptop workout-plan sync, including refresh and stale local cache.
3. Verify Quest completion success, duplicate completion, daily cap messaging, and server rollback behavior.
4. Rebuild the complete visual experience: landing, authentication, app shell, dashboard, quests, training, study, leaderboard, hunter profile and settings.
5. Test desktop, tablet and mobile layouts, keyboard navigation, reduced motion, loading/empty/error states and all primary actions.
6. Complete a focused security/secrets audit and remove only files proven unused, without deleting recovery backups or live contracts.
7. Publish a final evidence-based release report with screenshots, test results, deployment SHA and unresolved issues.

## Change safety

The 2.9.1 changes preserve Supabase Auth, RLS, server-authoritative progression, XP/rank calculations, existing training history and the eight-theme system. No user workout or progression records were intentionally deleted or rewritten.


## Follow-up engineering pass — 12 December 2026

### 2.8.0 implementation
- Native route transitions now use the browser View Transitions API when supported, including exit/enter motion for authenticated navigation and public Landing/Auth transitions. Unsupported browsers fall back to the existing lightweight route-enter animation.
- The transition callback is committed synchronously through React DOM `flushSync`, and the reduced-motion preference bypasses the effect.
- Card-level backdrop blur was removed from the general surface system and constrained further on tablet/mobile to reduce compositing work on low-power devices.
- Landing and Auth received additional page-level hierarchy, CTA, responsive, and focus-visible treatments. Existing theme tokens remain the source of color values.
- No new runtime dependency was added.
- Quality workflow actions were moved from Node 20-based action releases to `actions/checkout@v5` and `actions/setup-node@v5`, with Node 22 for the project toolchain.

### Fresh production observations
- Production homepage returns HTTP 200.
- Latest production runtime error aggregation for the previous 7 days returned no runtime errors.
- The previous 2.7.0 quality gate completed successfully: 81/81 unit/security regression tests, dependency audit, typecheck, lint, and Vite production build. The generated page chunks remain code-split; largest feature chunks were Study 35.31 kB, Settings 39.64 kB, LandingPage 51.38 kB (uncompressed).
- The 2.8.0 code and workflow changes have been pushed; their own CI and deployment must be checked independently before calling this release verified.

### Supabase security advisor — current open findings
The latest Supabase security issue scan completed and returned:
1. **Leaked Password Protection Disabled** — still requires enabling in Supabase Auth settings. This cannot be safely toggled through the database migration path.
2. **23 SECURITY DEFINER functions executable by authenticated users** — these include intentionally user-facing RPCs such as `dispatch_stryven_action`, `save_user_preferences`, and `sync_my_leaderboard_entry`, as well as clan/legacy workout RPCs. The warning is not proof of an exploit by itself. Each function requires a contract and caller review before changing grants; blanket revocation would break application flows.
3. **pg_net installed in public schema** — flagged by the advisor. The current extension reports non-relocatable in prior inspection, so do not attempt an unsafe schema move.

No broad permission revocations were made in this pass. Next security task is a per-function inventory of the 23 entries (who calls it, whether it must be exposed, ownership checks, fixed search_path, and EXECUTE grants), followed by targeted migration(s) only for functions proven unused or overexposed.

### Remaining release gates
- 2.8.0 CI must pass after the View Transition and workflow changes.
- Verify the 2.8.0 Vercel deployment SHA matches the final main SHA.
- Browser screenshot/interaction QA across Landing, Auth, Dashboard, Quests, Training, Study, Leaderboard, Profile, and Settings at desktop/tablet/mobile. The remote desktop image capture was not available as a usable browser session in this pass; visual sign-off remains open.
- Complete real account-level laptop↔phone sync checks for Training and Study, including conflict and offline recovery.
- Enable leaked-password protection and complete the targeted SECURITY DEFINER review.
- Do not award 10/10 until these gates have evidence.


### 2.8.0 release verification
- GitHub Actions run `49011842928` on commit `c6818027f3237d3dc6d23f8cc463fda7beaa48d0`: **success**.
- Passed: npm install, `npm audit --audit-level=high`, 81/81 tests, TypeScript typecheck, ESLint, and Vite production build.
- Vercel Production deployment `dpl_Gaw4inpND5kVhZGmEx2bgpvYK552`: **READY**, aliases include `https://stryven.vercel.app`, exact Git SHA matches the quality run.
- Homepage HTTP check: 200 OK.
- Runtime error aggregation: no errors in the last 7 days.

### Vercel production environment-variable review
- Project production environment contains only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Both are encrypted at rest in Vercel; Vercel returned no security issue flags for either variable.
- No service-role or server-secret environment variable is configured in this project's production environment.
- `.env.example` contains placeholders only.
- This is a review of Vercel project environment metadata and the tracked example file, not a complete GitHub secret-scanning report or proof that no credential was ever committed historically.

### Updated readiness assessment
The 2.8.0 release improves navigation motion, public/auth visual hierarchy, and low-end-device rendering cost. The engineering gate is green and production points to the tested SHA. The score remains **7.2/10 provisional** because this pass still lacks real browser screenshot/interaction coverage, a two-device sync test, full per-function SECURITY DEFINER remediation, and the user-side leaked-password-protection setting. A numerical 10/10 cannot be honestly certified until each gate is closed with evidence.


### Production asset verification
- Production `index.html` serves the new 2.8.0 asset hashes.
- The published CSS bundle contains the native View Transition rules and the landing-page refinement selectors.
- The published JavaScript bundle contains the `startViewTransition` and `flushSync` route handler implementation.
- The published service worker reports cache version `v2.8.0-route-motion`.

### SECURITY DEFINER review — permission and identity boundary
A metadata review of every public SECURITY DEFINER function was performed:
- 23 functions are executable by `authenticated`; **0 are executable by `anon`**.
- The `authenticated` and `anon` roles both lack CREATE privilege on the `public` schema, which reduces the risk of search-path object shadowing for functions pinned to `public`.
- Core progression RPCs (`dispatch_stryven_action`, `save_user_preferences`, `sync_my_leaderboard_entry`) use an empty search_path and explicitly bind operations to `auth.uid()`.
- Clan-management functions that do not directly call `auth.uid()` delegate to `can_manage_clan` / `is_clan_leader_exact` guards. The reviewed `set_clan_member_role` function checks the exact clan leader before changing a role.
- Legacy `syrox_*` workout RPCs remain authenticated-only and contain user ownership checks; they were not revoked because no complete dependency proof has yet been established and the existing backend contract is to be preserved.
- These checks reduce concern about the warnings but do **not** clear the Supabase advisor findings. A migration should only revoke functions after a full frontend/backend call-site and contract audit.



### 2.8.1 visual QA and correction
- Reviewed the production Landing page at desktop width: hero, CTA hierarchy, rank card, system architecture, interactive console preview, and module overview rendered without visible layout breakage in the inspected viewport.
- Reviewed production Signup and Login screens at desktop width.
- Visual inspection exposed a real Auth layout defect: the CSS override defined two grid tracks while the React children were each assigned six of twelve tracks, causing the form to fall below the visual panel instead of appearing beside it.
- Corrected `.stryven-auth` to use twelve explicit tracks, preserving the existing `lg:col-span-6` composition. The 2.8.1 production screenshot now shows the expected two-column visual/form split.
- Confirmed signup uses placeholders rather than hard-coded test credentials; no form submission or account creation was performed.
- The Landing/Signup/Login desktop pass is not a substitute for mobile or authenticated-module QA. Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile and Settings still need a full authenticated visual/interaction pass.

### 2.8.1 release verification
- GitHub Actions run `49012474800` on commit `c60f718ef54a0703f3b0bd5e3c7c83172dce79e9`: **success** (install, dependency audit, 81 tests, typecheck, lint, build).
- Vercel Production deployment `dpl_qDu3Yqf8dPkmzgb7WXLFYXjNHKWv`: **READY** and associated with the same code commit.
- Public `https://stryven.vercel.app` serves the 2.8.1 production release and service worker cache `v2.8.1-auth-grid-fix`.


### 2.8.2 mobile and browser verification
- The mobile Auth intro block was shortened with smaller heading scale, reduced vertical padding, and tighter benefit-list spacing. This brings the account form closer to the first viewport without removing the explanatory content.
- Production 390px viewport checks for Landing and Auth report `document.documentElement.scrollWidth === innerWidth` and `document.body.scrollWidth === innerWidth`; no horizontal overflow was detected.
- A 768px Auth viewport also reported no horizontal overflow.
- Chrome DevTools Protocol runtime monitoring on Landing and Auth recorded no JavaScript exceptions or error-level console entries. The only console info observed was the expected PWA install-banner suppression after the app captures the install prompt event.
- The mobile Auth screenshot on 2.8.2 shows the compacted intro and the start of the registration card within the first screen.

### 2.8.2 release verification
- GitHub Actions run `49013430355` on commit `cfdf4e70cea3ee71bc212c76ce420a4ce7fc1846`: **success** (install, dependency security audit, 81/81 tests, typecheck, lint, build).
- Vercel Production deployment `dpl_5L3aHoVnKbBLgsAZotMdhkF5FeJi`: **READY**, aliases include `https://stryven.vercel.app`, exact commit SHA matches the successful CI run.
- Production service worker reports `v2.8.2-mobile-auth`.

### Updated score
**7.0/10 provisional.** The public experience and Auth now have desktop and mobile visual evidence, and the engineering pipeline is green. This is still not 10/10: the seven authenticated workspaces need a logged-in desktop/tablet/mobile visual and interaction audit, real laptop↔phone data-sync verification is pending, and the leaked-password setting plus function-level Supabase advisor remediation remain open.


## 2.9.1 candidate follow-up — 12 December 2026

### Rank rewards reliability
- Rank claims are now server-first whenever the authenticated progression RPC is available. The UI waits for the server response before displaying a success toast or playing the reward sound.
- The local-only / missing-RPC fallback still records the reward locally and queues the progression action, preserving offline support.
- Claim buttons expose a disabled pending state; Claim All awaits each claim and reports only accepted claims.
- The SQL reward branch was inspected against the 20 frontend rank definitions: IDs, XP thresholds, and item IDs match. The existing rank-reward catalog tests also validate every reward resolves to a real catalog item.

### Hunter Profile Study analytics
- Profile previously read Study subjects from localStorage only, so a device with cloud subjects but an empty local cache could show incomplete Study breakdowns.
- Profile now reuses the Study domain hook, which merges cloud and local subjects and reads the same cloud-backed sessions and goals as the Study workspace.
- At the time of this initial follow-up note, this was still a main-branch candidate. The later 2.9.1 Production deployment section below supersedes that status.

### Leaderboard schema verification
The live Supabase `public.leaderboard` table contains the extended fields requested by the current client query: `weekly_xp`, `week_key`, `best_streak`, `total_points`, `discipline_score`, `tasks_completed`, `rank_id`, `rank_name`, `rank_emoji`, and `aura_color`. The former “extended columns await migration” notice should therefore no longer be caused by missing columns in the current database. If it persists in an existing browser, the remaining likely cause is a stale client/PWA build or API schema cache, not an absent leaderboard column.

### 2.9.1 engineering verification
- GitHub Actions run `49014463418` on commit `ad959bd9168b3d5022c9431fb83f63306b1cf783`: **success** — dependency security audit, 81/81 tests, TypeScript, ESLint, and production build.
- Current main branch includes the cloud-backed Profile Study change and rank-claim reliability improvements.
- At the time of this initial follow-up note, Production still served the 2.9.0 code line. The later 2.9.1 Production deployment section below supersedes that status.

### Deployment quota blocker
A manual Vercel deployment request was initially rejected with HTTP 402: `api-deployments-free-per-day`. A subsequent automatic Git deployment succeeded; see the later 2.9.1 Production deployment section below. No project billing/security setting was changed.

### Current honest score
**7.2/10 provisional — not AAA certified.** Public Landing and Auth have desktop/mobile screenshot review and responsive overflow checks. The quality gate is green. Remaining blockers at the time: authenticated visual/interaction QA for the seven workspaces, real laptop↔phone sync verification, Supabase leaked-password protection, and final targeted cleanup of advisor warnings. The deployment blocker was subsequently resolved.


## 12 December 2026 — live Supabase security re-audit

A fresh production read-only audit was run against project `qpjnxqrkyrfhxvadvhmv` after the 2.9.1 candidate work.

### Verified database controls
- Project status: `ACTIVE_HEALTHY`, PostgreSQL 17.11.
- All **34/34** tables in the exposed `public` schema have RLS enabled; **0/34** are missing RLS.
- No `SECURITY DEFINER` function in `public` is executable by `anon`.
- The 23 authenticated-executable SECURITY DEFINER findings are authenticated RPCs, not anonymous endpoints. Each was inspected for a direct `auth.uid()` identity reference or delegation to the `can_manage_clan` / `is_clan_leader_exact` identity checks. The role-change function `set_clan_member_role` delegates to `is_clan_leader_exact`.
- `public`, `auth`, and `extensions` all deny schema CREATE to `anon`, `authenticated`, and `PUBLIC`. The fixed search paths on the clan functions therefore cannot be shadowed by those API roles.
- The security linter's remaining findings are: leaked-password protection disabled, 23 authenticated-callable SECURITY DEFINER functions, and `pg_net` installed in `public`.

### Decisions — no unsafe blanket remediation
- Do **not** revoke authenticated EXECUTE from all 23 functions: several are required by the app's progression, preferences, leaderboard, clan, and workout RPC flows.
- Do **not** mass-convert them to SECURITY INVOKER: the RPCs intentionally perform owner-checked writes across RLS-protected tables.
- `pg_net` is currently non-relocatable in this database; do not attempt a blind schema move.
- The backup schema `stryven_recovery_backup_20261212` remains intact. Its no-primary-key and unused-index advisor notices are informational backup-schema artifacts; they are not a reason to alter production tables or delete backup data.

### Repository secret/config scan
- The recursive `main` tree contains `.env.example` only among environment-file candidates; it contains placeholder Supabase URL and public anon-key values, not credentials.
- No tracked `.env`, service-role key file, PEM/private-key file, or file named as a secrets/credentials store was present in the repository tree at scan time.
- This is a tracked-file/path audit, not a guarantee that no secret ever appeared in commit history or GitHub Actions settings. GitHub secret-scanning alert access was not available through the connected repository tools.

### Manual Auth control still outstanding
Leaked Password Protection is a Supabase Auth dashboard control and is not exposed by the connected project tools. It remains disabled; it has not been changed. Enable it in Supabase Dashboard → Authentication → Attack Protection → Leaked Password Protection.

### Score remains 7.2/10 provisional
This re-audit confirms important database protections, but it does not replace authenticated browser QA or cross-device user-data verification. The successful 2.9.1 production deployment is recorded below. A numeric 10/10 rating would be misleading while those release gates remain open.


### 2.9.1 Production deployment — verified
- The Vercel Git integration automatically started a new Production deployment from main commit `4acb8dd96ba07c7b8fd659728004adfd8344f13b`.
- Deployment `dpl_Hb8TduUBg1SCbbjTUEaR2bj9KuGz` reached **READY** and its Production aliases include `https://stryven.vercel.app`.
- The deployed build identifies itself as `stryven@2.9.1`; the production service worker now serves `v2.9.1-profile-cloud`.
- Production HTTP checks returned 200 for the root page, signup route, and service worker.
- This resolves the previous deployment-quota blocker for the 2.9.1 candidate. A later doc-only audit commit is also being picked up by Vercel's Git integration; it does not change application behavior.


### Audit document correction
Older scorecard paragraphs and historical release notes above describe earlier 2.6–2.8 snapshots. The current release is **2.9.1**, deployed to Production and confirmed by the live service-worker cache. The current 7.2/10 provisional score and the latest database findings in the dated sections below supersede historical notes where they conflict.



## 2026-12-12 — Follow-up implementation

- Added a lightweight CSS route-entry fallback for browsers without the View Transitions API; both the fallback and native transitions respect the reduced-motion setting.
- Migrated Dashboard Study summaries to the same `useStudy` cloud/local merged source used by the Study workspace and Hunter Profile. This removes the previous Dashboard-only local-subject read path, which could display stale or missing subjects after switching devices.
- Made XP trajectory chart points keyboard operable: focus, Enter/Space selection, arrow-key stepping, and accessible point labels.
- GitHub Actions quality gate run `49020866708` passed: 81/81 tests, dependency audit, TypeScript typecheck, ESLint, and production build.
- Vercel deployment quota currently rejects additional deployments with HTTP 402 (`api-deployments-free-per-day`). A production build created from the intermediate Dashboard commit was temporarily rolled back to the last known-good 2.9.1 deployment while the corrected source completed CI. Production alias `stryven.vercel.app` is verified to point to deployment `dpl_4E5kyLZHYUjX38rokTBk8YgeECR5`; the latest corrected source remains on `main` and is not yet live.
- This is not a 10/10 sign-off. Authenticated end-to-end browser QA, real cross-device verification, complete visual rebuild across every module, and the remaining manual Supabase Auth leaked-password protection setting remain release gates.


## 2026-12-12 — 2.9.2 source verification and production state (correction)

- Source version metadata is now **2.9.2** (`package.json`, lockfile root package, `src/lib/version.ts`, and service-worker cache identifier).
- The authoritative quality-gate run for source commit `ed9c2fb372a54990fe3aa59cfb93cc2d249aa822` is GitHub Actions run **49021024795**, conclusion **success**. Its completed job confirms dependency security audit, unit/security regression tests, TypeScript typecheck, ESLint, and production build all passed.
- Correction to the earlier follow-up note: run `49020866708` was not the final verified quality gate. Use run `49021024795` as the verified 2.9.2 result.
- Production is **not** on 2.9.2. The live alias `stryven.vercel.app` currently points to last-known-good deployment `dpl_4E5kyLZHYUjX38rokTBk8YgeECR5` (2.9.1). Vercel rejected new deployment creation with HTTP 402 due to the free daily deployment quota. No billing change was made.
- Therefore, 2.9.2 changes are verified on GitHub main but are not yet user-facing in Production. Do not describe the current live site as 2.9.2 until the alias is verified against a successful deployment.
