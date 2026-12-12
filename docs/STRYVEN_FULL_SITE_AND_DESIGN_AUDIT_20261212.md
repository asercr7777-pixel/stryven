# STRYVEN — Full Product, Page & Design Audit

**Audit date:** 12 December 2026  
**Audited branch:** `main`  
**Production project:** Vercel `aser` / `stryven.vercel.app`  
**Release baseline at audit start:** `2.4.1`  
**Audit type:** source-code, architecture, database-schema, CI-log, and Supabase-advisor review.

> **Scope note:** The scores below are qualitative design/code-structure scores based on the current source. A fresh authenticated browser session and real-device screenshot pass were not available during this audit. Therefore, these scores are not a claim that every visual state, animation, breakpoint, or account-specific flow was pixel-verified in a live browser.

---

## 1. Executive verdict

STRYVEN has a coherent product identity and the active application is now organized around seven signed-in modules: Dashboard, Quests, Training, Study, Leaderboard, Hunter Profile, and Settings. Public Landing, Authentication, Password Reset, and first-run Onboarding are also present.

**Overall design/code-structure score: 7.2/10.**  
**Release confidence: not yet a clean pass.** The production deployment inspected was READY, but the latest inspected CI run failed before TypeScript, lint, and production build could execute. The failure was a malformed regular expression in the newly added security regression test—not a reported application runtime failure. The test source was corrected in a follow-up commit; a fresh successful CI run is still required.

The strongest areas are the Study workspace, the consistent design tokens, the seven-category Settings architecture, and the server-side progression model. The main design weakness is that the visual language is highly consistent but also repetitive: many pages reuse the same dark panels, thin borders, compact labels, and four-pixel geometry. This can make the product feel like one repeated dashboard template rather than a set of distinct premium experiences.

## 2. Page-by-page review

| Page / surface | Score | Current strengths | Problems / improvement opportunities |
|---|---:|---|---|
| Landing Page | 8.0/10 | Clear product positioning, strong hero stage, section navigation, module previews, rank explorer, FAQ, responsive navigation patterns. | Long, content-heavy page; the hero relies on the same core hunter artwork reused by Auth/Reset; needs stronger visual pacing and more distinct product screenshots/states rather than repeated promotional panels. |
| Authentication | 7.5/10 | Dedicated split-screen composition, email/password validation, password-strength feedback, confirmation flow, forgot-password recovery, mobile layout fallback. | Reuses Landing artwork; mobile left panel still occupies a substantial minimum height before the form; signup/login states should be checked for keyboard, autofill, error placement, and small-height devices. |
| Password Reset | 7.0/10 | Separate recovery screen, clear password confirmation, loading/success/error states. | Desktop-only visual side panel is hidden on smaller screens; should be checked for recovery-token expiry, expired-link recovery, and mobile vertical space. |
| Onboarding | 7.5/10 | Three-step first-run flow, codename setup, theme selection, direct entry into Study. | Small starter theme subset compared with all eight themes; ensure onboarding does not feel like another generic modal and that skip/back/progress states remain clear. |
| Dashboard | 7.0/10 | Strong progression overview, rank/XP, quick actions, daily quest state, training and Study summaries, activity range controls. | High information density and many competing metrics; some attributes intentionally show “Not tracked”, which can read as unfinished; needs clearer hierarchy between the one most important daily action and secondary analytics. |
| Quests | 7.5/10 | Main/custom quest distinction, category labels, status filters, XP guardrails, edit/delete dialogs, empty states. | The page is interaction-heavy and can become a long list; prioritize today's incomplete tasks, reduce repeated card chrome, and verify modal behavior on mobile. |
| Training | 7.0/10 | Six-day split, day navigation, exercise logging, rest/session timers, history, exercise editing/media. | Large page component (906 lines); many controls and data blocks compete for attention; six-day navigation and exercise logging need dedicated narrow-screen and long-session testing; visual hierarchy should emphasize the active workout. |
| Study | 8.0/10 | Focus Workbench, subject management, daily/weekly goals, analytics, session history, timer persistence, XP guardrails. | The strongest task-focused page, but focus mode should remain visually dominant; subject/goal forms and analytics should be checked for overflow and clear empty states on mobile. |
| Leaderboard | 6.5/10 | All-time/weekly/streak modes, privacy visibility controls, pagination, loading/offline states. | Source still contains the message “Extended leaderboard columns await database migration”. The live database schema currently includes `weekly_xp`, `week_key`, and `best_streak`; if this message appears, the issue is no longer explained by those columns being absent. Investigate the actual query error, PostgREST schema cache, grants/RLS, and RPC response instead of repeating the migration. |
| Hunter Profile | 7.0/10 | 20-rank roadmap, claimable rewards, loadout/equipment, portrait, progression metrics, Study metrics. | Very large page component (989 lines) and many reward/collection states; the rank reward roadmap can become visually dense; distinguish locked, claimable, claimed, and equipped states more strongly and verify every claim action against server state. |
| Settings | 7.5/10 | Seven clear categories: Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, Data & Account; desktop sidebar and compact mobile category grid. | Seven categories are a good information architecture, but each category still needs a full overlap/scroll audit at mobile widths; destructive reset/cache/account controls need especially clear separation and confirmation. |
| App Shell / Navigation / Top Bar | 7.5/10 | Seven active modules, desktop collapsible rail, mobile primary tabs plus More sheet, rank/XP context, query-based navigation. | Mobile More sheet and active-page state need hands-on testing; the shell should not compress the page title/actions or create multiple competing horizontal bars on short screens. |

## 3. Global design-system findings

### What is working
- The eight theme palettes are tokenized in `src/theme.css`.
- Global focus-visible, reduced-motion, high-contrast, compact-density, and safe-area rules exist in `src/index.css`.
- Reusable surfaces and buttons are defined centrally (`sv-panel`, `sv-surface`, `sv-monolith`, `sv-ledger`, `btn-primary`, `btn-ghost`).
- The visual identity is recognizable: dark Obsidian surfaces, restrained accent colors, monospace telemetry, and Hunter/RPG motifs.

### Main design problems
1. **Too much repeated panel treatment.** Many screens use the same bordered dark rectangle with similar padding and typography. Keep the design language, but give each module its own composition and visual focal point.
2. **Insufficient hierarchy in data-heavy screens.** Dashboard, Training, Leaderboard, and Profile need one clear primary action/metric per viewport; secondary information should be quieter.
3. **Small supporting text.** Numerous labels use 10–12px mono text. Keep micro-labels for telemetry only; increase ordinary descriptions, form helper text, and empty-state copy.
4. **Artwork repetition.** Landing, Auth, and Password Reset reuse the same hunter image. Use a consistent art direction but distinct crops/scenes or a more restrained background treatment.
5. **AAA needs composition, not just tokens.** Changing colors, borders, and radii alone will not create a major redesign. The page layouts, content rhythm, component proportions, typography scale, navigation behavior, and module-specific interaction states must also change.
6. **Large view components.** Training (906 lines), Profile (989 lines), Settings (512 lines), and Quests (492 lines) are costly to maintain and increase the risk of regressions. Split by meaningful page sections and domain behavior without changing data contracts.
7. **Responsive claims need proof.** Responsive utility classes exist, but a code scan does not prove no clipping, overlap, or awkward scroll behavior. A real browser pass at 360/390/768/1024/1440 widths is still required.

## 4. Database and cloud integration findings

### Confirmed live schema
- The `leaderboard` table includes `weekly_xp`, `week_key`, and `best_streak`.
- The live migration history includes the Study/leaderboard convergence migration and the December 12 leaderboard/progression repair migrations.
- The live public schema includes the Study system tables and the progression/security tables inspected for this audit.
- The earlier security recovery migration and Study subject index are present in the live migration history.

### Items still requiring attention
- **Leaderboard fallback notice:** the database columns exist; reproduce and capture the exact query/RPC error before changing schema again.
- **Supabase leaked-password protection:** still reported disabled. Enable it in Authentication → Attack Protection.
- **23 SECURITY DEFINER advisor warnings:** review each function individually. Some progression and authorization functions are intentionally privileged; do not mass-revoke execution or change them to SECURITY INVOKER without reviewing call sites, `auth.uid()` checks, grants, and RLS dependencies.
- **pg_net in public:** one extension-placement warning remains. It was not moved because the installed extension reports itself non-relocatable; do not force a move.
- **43 unused-index notices:** these are informational and may reflect low traffic or infrequent workflows. Do not bulk-drop indexes without workload/query-plan review.
- **Recovery backup schema:** four backup tables without primary keys are present in `stryven_recovery_backup_20261212`. Retain until the owner validates restored data and explicitly approves cleanup.
- **Legacy database objects:** historical Story, clan/season, and Syrox workout structures remain in the database. They are not proof that those modules are active in the current UI. Inventory dependencies before any deletion.

## 5. CI and release verification

### Latest inspected failed run
- Workflow run: `48981427229`
- Commit: `bf08072abd9747e2f36c8932a03ba14c53652762`
- Result: 65 passed, 1 failed, 66 total.
- Root cause: `src/lib/anticheat.test.ts` contained malformed regex literals in the latest recovery-migration assertions. Node failed to parse the test file with an “Unterminated group” SyntaxError. Typecheck, lint, and build were skipped because the test step failed first.

### Follow-up correction
The malformed regex escaping in the four recovery-migration assertions was corrected in a follow-up commit. The regex correction was verified by workflow run #42 (commit `e457a150bacabed1c48500008bcca10b1aa7a8cc`), where dependency audit, all 66 tests, TypeScript, lint, and production build passed. The subsequent Leaderboard fallback-copy change was also verified by workflow run #45 (commit `36af86202b3369d4fe9335011529c10d0887b402`); all quality-gate steps passed.

### Production snapshot at audit start
- Vercel deployment: READY
- Production alias: `stryven.vercel.app`
- Latest inspected production deployment: READY, alias `stryven.vercel.app`.
- Latest inspected deployed commit: `36af86202b3369d4fe9335011529c10d0887b402` (`fix: remove misleading leaderboard migration fallback copy`).
- The latest deployment includes the corrected security-test regex, refreshed README, audit report, and corrected Leaderboard fallback wording.

## 6. Priority-ranked action plan

### P0 — Release correctness
1. Confirm the new CI run passes tests, TypeScript, lint, and production build.
2. Confirm Vercel production is deployed from the newest `main` commit.
3. Reproduce the Leaderboard fallback notice using the actual signed-in flow; capture the underlying PostgREST/RPC error.
4. Enable leaked-password protection in Supabase Auth.

### P1 — Functional verification
1. Run real-account phone → laptop → phone sync checks for Quests, Training, Study, and Profile.
2. Verify all 20 rank reward claim/equip states against the persisted inventory.
3. Verify Leaderboard all-time, weekly, streak, hide/show, and pagination.
4. Test reset-password links, signup confirmation, session persistence, logout, and account recovery.
5. Test PWA install, offline reload, service-worker update, and cache reset.

### P2 — Design improvement
1. Recompose Dashboard around one dominant daily command and a quieter analytics layer.
2. Recompose Training around the active day/session; move secondary history and exercise management into clearer sub-surfaces.
3. Give Profile a clearer rank-reward roadmap and a more compact equipment/loadout presentation.
4. Make Leaderboard's weekly/streak states visually distinct and remove misleading migration copy when the schema is present.
5. Refine Landing/Auth artwork and typography rhythm; avoid repeating the same hero image as the only visual anchor.
6. Audit all Settings categories at phone widths for overlap, truncation, and long-scroll fatigue.

### P3 — Maintenance and cleanup
1. Update remaining documentation and release metadata to match the active product.
2. Inventory dead Story/Clan/Syrox code and tables; delete only after proving no active imports, RPC calls, triggers, policies, or user-data dependencies.
3. Split oversized view components into focused sections without changing public APIs or persistence contracts.
4. Review security-definer functions individually and review unused indexes with real query plans.

## 7. What this audit does not claim

- It does not claim every page was visually inspected in a live authenticated browser.
- It does not claim real-account cross-device tests have been completed.
- It does not claim all 23 SECURITY DEFINER warnings are vulnerabilities.
- It does not claim unused indexes are safe to delete.
- It does not authorize deleting legacy tables, backup data, or historical user records.

**Final assessment:** STRYVEN has a solid functional foundation and a recognizable visual identity, but it is not yet at a verified AAA finish. The highest-value next step is to close the CI/release gap and complete real-account verification, then do a composition-level redesign of the most repetitive/dense pages rather than another cosmetic token pass.
