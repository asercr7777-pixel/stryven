# STRYVEN — Phase 1: AAA Complete Experience Redesign Blueprint

**Product:** STRYVEN — Personal Development Operating System  
**Repository:** `asercr7777-pixel/stryven` (`main`)  
**Reference Baseline:** `docs/STRYVEN_PHASE_1_AUDIT.md`  
**Phase Scope:** Experience A (Public Website), Experience B (Authentication), Experience C (Core 8-Module Application + Optional First-Run Onboarding). Excludes Study Section, new Background Engine expansion, database edits, and code implementation.

---

## 1. Product Vision & Brand Constitution

STRYVEN is a **personal development operating system** built for individuals who treat daily discipline, physical training, and long-term self-mastery with operational seriousness. Inspired by the clarity of high-grade command instruments and the ascending progression feeling of Hunter systems, STRYVEN transforms everyday commitments into verified XP, deterministic ranks, attributes, and unbroken streaks.

### Brand Pillar Matrix
- **Precision Over Ornament:** Every pixel exists to measure, guide, or confirm real execution. Zero fabricated telemetry, zero fake progress scores, zero decorative clutter.
- **Architectural Authority:** Surfaces look milled from anodized obsidian aluminum and matte basalt—held together by crisp `1px` hairlines, measured radial ambient light, and razor-sharp tabular numbers.
- **Earned Prestige:** Visual elevation, rank crests, titles, frames, and auras unlock strictly through logged activity. Early ranks feel grounded and raw; high ranks earn refined metallic and spectral restraint rather than cheap neon overload.
- **Calm Focus Under Load:** Whether checking off morning quests or timing a 45-minute strength session, the interface removes cognitive noise and highlights the single next meaningful action.

---

## 2. AAA Art Direction Exploration & Selection

### Direction A — Advanced Hunter System ("Monolith Protocol")
- **Visual Identity:** High-ceremony Hunter bureau terminal blending dark monolith stone slabs with etched rank crests, sharp chamfered/angular accents, and ranked tier heraldry.
- **Color Philosophy:** Deep basalt obsidian (`#080A0F`), cool titanium ink, rank-driven spectral highlights (bronze through sovereign gold), dramatic warm/cool rim splits.
- **Typography:** Architectural condensed uppercase display (`Chakra Petch` / `Barlow Condensed`) paired with neutral UI sans and crisp monospace rank telemetry.
- **Layout Philosophy:** Asymmetric dossier frames with bold focal progression crests and prominent rank trajectory headers.
- **Navigation Concept:** Left icon/sigil rail anchored by a persistent Hunter crest badge; modal transitions feel like unlocking sealed dossiers.
- **Surface Design:** Layered bevelled slabs (`10px–12px` radius), subtle diagonal scan-sheen hairlines on claimable rewards, metallic inner top edge (`inset 0 1px 0`).
- **Lighting & Depth:** Top-edge specular catchlights (`rgba(255,255,255,0.06)`), focused radial crest backlights behind active ranks and boss cards.
- **Iconography:** Sharp angular geometric vectors + geometric rank glyphs.
- **Motion:** Crisp snapping reveals (`160ms`, sharp ease-out) and ceremonial rank-up ring expansion.
- **Landing / Auth / App Concept:** Dramatic monolith worldbuilding hero -> sealed dossier auth gate -> crest-first daily command dashboard.
- **Tradeoff:** Risks leaning too close to theatrical game-HUD clichés during daily routine checklists if not tightly restrained.

### Direction B — Premium Futuristic Operating System ("Chronos OS")
- **Visual Identity:** Ultra-clean, industrial spatial OS reminiscent of precision aerospace flight decks and Leica/Braun minimalist hardware UIs.
- **Color Philosophy:** True neutral graphite (`#090B0E`), 60% matte canvas / 30% structural slate / 10% surgical accent focus. Strict semantic green/amber/crimson state discipline.
- **Typography:** Geometric precision (`Plus Jakarta Sans` + `JetBrains Mono` strictly tabular), strict 12px legibility floor, hairline editorial dividers.
- **Layout Philosophy:** Split-pane architectural grids, zero nested card boxes, whitespace separation (`24px–32px`), high-density scan rows.
- **Navigation Concept:** Collapsible ultra-quiet left workspace rail + clean contextual breadcrumb bar with zero decorative badges or ticking clutter.
- **Surface Design:** Flat anodized matte panels (`14px` outer / `10px` inner), zero heavy drop shadows, `1px` structural hairline borders.
- **Lighting & Depth:** Ultra-subtle ambient atmospheric gradient (`<= 8%` opacity) + hairline surface steps (`<= 6%` luminance delta per tier).
- **Iconography:** Monochrome `1.75px` Lucide line vectors exclusively; zero emojis anywhere in interface chrome.
- **Motion:** Sub-`180ms` tactile state shifts (`cubic-bezier(0.16, 1, 0.3, 1)`), compositor-only opacity/transform.
- **Landing / Auth / App Concept:** Editorial OS hardware launch site -> razor-clean minimalist auth split -> ultra-fast distraction-free productivity deck.
- **Tradeoff:** Can feel clinically cold and lose the visceral "Hunter progression & rank ascension" soul that differentiates STRYVEN from Linear/Notion.

### Direction C — Cinematic Hybrid System ("Aegis Obsidian")
- **Visual Identity:** Fuses the **architectural discipline and tactile clarity of an OS (Direction B)** with the **ceremonial rank prestige, spatial depth, and atmospheric lighting of an advanced Hunter system (Direction A)**.
- **Color Philosophy:** Each of the 8 themes receives a fully calibrated neutral-to-surface gradient (warm stone-obsidian for `Forge`/`Titan`/`Shogun`; cool slate-abyss for `Void`/`Nexus`/`Overdrive`; deep forest/plum obsidian for `Rogue`/`Eclipse`) under a strict 60-30-10 rule.
- **Typography:** `Chakra Petch` (crafted structural authority for Hero, Rank Tiers, Section Anchors) + `Plus Jakarta Sans` (effortless reading at 14–16px) + `JetBrains Mono` (`tabular-nums` strictly for XP, timers, dates, rankings).
- **Layout Philosophy:** Page-purpose geometry—Landing uses narrative storytelling cadence; Auth uses an asymmetric architectural gateway; Dashboard uses a focal Command Deck; Quests uses a crisp Tactical Ledger; Training switches to a focused Session Chamber; Evolution becomes an Intelligence Studio.
- **Navigation Concept:** Quiet collapsing left rail on desktop + distraction-free breadcrumb header; mobile thumb-zone bottom bar + upward module sheet honoring the `<= 15%` viewport height budget.
- **Surface Design:** Single-level architectural panels (`sv-panel`) with `1px` calibrated hairline borders and interior whitespace dividers (`hairline-divider`) replacing legacy "card-inside-card" clutter.
- **Lighting & Depth:** Purposeful single-source top-corner ambient glow (`<= 14%` peak opacity) + subtle rim catchlight (`1px solid rgba(255,255,255,0.05)`) + focused spotlight reserved strictly for active Rank Crests, Claimable Trials, and Active Workout Timers.
- **Iconography:** Unified `1.75px` Lucide stroke grammar for all UI controls, tabs, and statuses; geometric SVG crests for the 20 Hunter Ranks; optional user-chosen avatar emblem kept exclusively inside the personal avatar frame.
- **Motion:** Weighted precision physics (`140ms–220ms` micro-feedback, `260ms` sheet/modal choreography, `450ms` XP/progress fills) with instant zero-latency access and automatic `0.01ms` flattening under reduced motion.
- **Landing / Auth / App Concept:** Cinematic architectural product showcase -> calm high-trust split gateway -> distinct purpose-built OS workspaces.

### Final Selection: **Direction C — Cinematic Hybrid System ("Aegis Obsidian")**
**Why it wins:** Direction C delivers a genuine international AAA product identity that neither looks like a generic SaaS template (avoided by incorporating Direction A's bespoke Hunter Rank progression geometry and ceremonial moments) nor feels like an amateur game HUD (avoided by enforcing Direction B's whitespace discipline, 60-30-10 restraint, semantic tokens, and zero visual noise). Crucially, its matte anodized surfaces, single-elevation depth, and compositor-only animations remain fast on low-powered hardware.

---

## 3. Complete Design System Specification

### 3.1 Color Architecture & Fixing Theme Leakage
Currently in `src/theme.css`, non-`void` themes only override `--site-bg`, `--ink-950..800`, and `--accent-*`, causing Void's cool blue-slate `--ink-700..100`, cyan `--frost-*`, and `--gold-*` to leak onto warm themes (`Titan`, `Forge`, `Shogun`).

**Solution:** Refactor all color tokens into clean **RGB space-separated triplets** (`R G B`) supporting Tailwind `<alpha-value>` modifiers, organized into 4 semantic layers defined **exhaustively inside every single `[data-theme='...']` block**:

1. **Canvas & Surface Ladder (60% / 30%):**
   - `--bg-canvas`: Primary viewport background
   - `--bg-elevated-1`: Primary panel surface (luminance +3% to +5% over canvas)
   - `--bg-elevated-2`: Interactive row / well / segmented track (+6% to +9% over canvas)
   - `--bg-overlay`: Backdrop scrim (`0 0 0` / calibrated dark veil)
2. **Neutral Ink Ladder (Calibrated Cool, Neutral, or Warm per Theme):**
   - `--ink-primary` (text headings/primary figures — min `12:1` contrast on surface)
   - `--ink-secondary` (body copy — min `7:1` contrast)
   - `--ink-muted` (metadata/labels — **min `4.6:1` WCAG AA contrast guaranteed**)
   - `--ink-subtle` (disabled / placeholder — calibrated legibility)
3. **Border & Hairline System:**
   - `--line-hairline` (default `1px` panel border at `/ 0.12`)
   - `--line-subtle` (internal row dividers at `/ 0.07`)
   - `--line-focus` (accessible focus ring, high-contrast calibrated)
4. **Intent & Semantic State Tokens (10% Accent Budget):**
   - `--accent-400`, `--accent-500`, `--accent-600` (Replaces misleading Tailwind `ember-*` class naming with semantic `accent-*`!)
   - `--accent-secondary-400`, `--accent-secondary-500` (Replaces un-themed `frost-*` so each theme pairs a deliberate secondary telemetry hue)
   - `--status-success`: Emerald (`52 211 153` / `#34d399`) + paired check icon/text (never hue-only)
   - `--status-warning`: Amber (`251 191 36` / `#fbbf24`) + paired alert icon/text
   - `--status-danger`: Crimson (`251 113 133` / `#fb7185`) + paired icon/text
   - `--status-gold`: Sovereign Gold (`250 204 21` / `#facc15`) reserved for Rank Milestones & Claimable Boss Trials

### 3.2 Deliberate Art Direction for All 8 Themes

| Theme ID | Mood & Material Inspiration | Neutral Ink Temperature | Canvas (`--bg-canvas`) | Elevated 1 | Primary Accent (`--accent-500`) | Secondary Telemetry (`--accent-sec-400`) | Ambient Atmosphere |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **`void`** *(default)* | Deep orbital obsidian & astral violet | Cool Graphite-Slate | `7 9 15` | `13 17 26` | Astral Violet `139 92 246` | Ice Cyan `103 232 249` | Quiet upper-right violet & lower-left cyan nebula wash |
| **`forge`** | Milled gunmetal, warm charcoal & kiln ember | Warm Basalt-Ash | `12 10 10` | `21 18 17` | Forge Orange `249 115 22` | Molten Amber `251 191 36` | Subtle lower-ember directional thermal glow |
| **`nexus`** | Deep ocean telemetry & precision cyan | Cool Abyssal Blue-Gray | `5 11 18` | `10 20 31` | Telemetry Cyan `6 182 212` | Cobalt Blue `96 165 250` | Crisp radar-horizon cool cyan wash |
| **`shogun`** | Smoked lacquerware, dark iron & vermilion | Warm Crimson-Charcoal | `14 6 9` | `25 11 16` | Vermilion Rose `244 63 94` | Lacquer Gold `253 186 116` | Diagonal vermilion silk-edge backlight |
| **`titan`** | Monolithic limestone, dark bronze & sovereign gold | Warm Stone-Umber | `13 11 8` | `23 20 14` | Sovereign Gold `234 179 8` | Warm Sand `253 230 138` | Architectural zenith gold rim wash |
| **`rogue`** | Moss-slate carbon & nocturnal emerald | Botanical Slate-Green | `7 12 9` | `14 23 18` | Precision Emerald `16 185 129` | Lime Frost `163 230 53` | Low-luminance emerald perimeter vignette |
| **`eclipse`** | Deep plum onyx & corona magenta-violet | Cool Plum-Slate | `9 6 16` | `17 12 29` | Corona Purple `147 51 234` | Soft Rose-Glow `244 114 182` | Overhead coronal purple arc wash |
| **`overdrive`** | Brushed aerospace steel & electric cobalt | Cool Steel-Gray | `6 10 17` | `12 19 32` | Electric Cobalt `59 130 246` | Arctic Sky `125 211 252` | Precision steel blue lateral light gradient |

*Rule:* All chart tooltips, `<input type="date">`, scrollbars, SplashScreen, and modal backdrops read from CSS variables (`rgb(var(--bg-elevated-1))`, `rgb(var(--ink-primary))`, `rgb(var(--line-hairline))`) — **zero hardcoded `#070a12` or `#0d111a` anywhere.**

### 3.3 Typography Scale & Rules
- **Font Families (Preserving the 2+1 Budget):**
  - **Display (`font-display`):** `"Chakra Petch"` — weights `600`, `700`. Used strictly for brand mark, hero display titles, page titles, rank names, and KPI hero numerals.
  - **Body & UI (`font-sans`):** `"Plus Jakarta Sans"` — weights `400`, `500`, `600`, `700`. Primary prose, labels, inputs, navigation, buttons.
  - **Telemetry & Precision (`font-mono`):** `"JetBrains Mono"` — weights `400`, `500`, `600`, `700` paired with `font-variant-numeric: tabular-nums`. Used strictly for XP counts, clocks, timers, dates, percentages, and leaderboard standings.
- **Type Scale (Enforcing `12px` Minimum Readable Floor — Zero `9px`/`10px` Chrome):**
  - **Display Hero:** `clamp(2.25rem, 4.2vw, 3.75rem)` (`36–60px`), line-height `1.06`, `tracking-[-0.02em]`, `text-wrap: balance`.
  - **Page Title (`<h1>`):** `clamp(1.5rem, 2.2vw, 2rem)` (`24–32px`), weight `700`, `text-wrap: balance`.
  - **Section Heading (`<h2>`):** `1.25rem` (`20px`), weight `700`, line-height `1.25`.
  - **Card / Module Title (`<h3>`):** `1.0625rem` (`17px`), weight `600`.
  - **Body Standard:** `0.9375rem` (`15px`) on public pages / `0.875rem` (`14px`) in console rows, line-height `1.55–1.65`, measure `<= 70ch`.
  - **Metadata & Eyebrows:** `0.75rem` (`12px`, `leading-4`) minimum across all kickers, chart axis ticks, calendar weekday letters, and mobile tab captions. (Eliminates all 50 legacy `text-[9px]` / `text-[10px]` / `text-[11px]` instances).
- **Dark-Mode Optical Compensation:** Secondary dark text applies subtle `+0.005em` letter-spacing at `12px–14px` and avoids weights below `400`.

### 3.4 Spacing, Grid, Elevation, Radius & Lighting System
- **Spacing Scale:** Strict `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96px`). Section vertical cadence inside app views: `24px` (`gap-6`); Landing page editorial bands: `80px–112px` desktop / `56px` mobile.
- **Spatial Containment Math:** Container outer padding is always `>=` internal child spacing (`20px–24px` panel padding vs `12px–16px` child stack gaps).
- **Layout Grid:**
  - Desktop App Container: `max-w-[1360px] mx-auto` centered inside sidebar-offset workspace (`248px` expanded / `72px` collapsed rail).
  - Public Landing Container: `max-w-[1280px] mx-auto px-5 sm:px-8`.
- **Breakpoints:** Mobile `< 640px`, Large Mobile/Phablet `sm: 640px`, Tablet `md: 768px`, Desktop Shell Switch `lg: 1024px`, Wide Monitor `xl: 1280px` & `2xl: 1536px`.
- **Single-Elevation Surface System:**
  - **`.sv-panel` (Tier 1 Primary Container):** `background: rgb(var(--bg-elevated-1) / 0.92)`, `border: 1px solid rgb(var(--line-hairline) / 0.13)`, `border-radius: 16px`, subtle shadow `0 12px 30px rgb(0 0 0 / 0.28)` + top catchlight `inset 0 1px 0 rgb(255 255 255 / 0.04)`.
  - **`.sv-well` (Tier 2 Interactive Row / Well — *Flat, No Shadow*):** `background: rgb(var(--bg-elevated-2) / 0.65)`, `border: 1px solid rgb(var(--line-subtle) / 0.09)`, `border-radius: 10px` (respecting $r_{\text{inner}} = 16 - 6 \le 10\text{px}$). Used for list rows and interactive controls—**never nested multi-border card-inside-card stacks**.
  - **`.sv-divider`:** `border-t border-[rgb(var(--line-subtle)/0.09)]` separates sub-sections cleanly with whitespace instead of extra boxes.
- **Anti-Slop Bans Enforced:** Zero `border-l-4` accent stripes, zero decorative pulsing dots (`animate-pulse`), zero fake telemetry bars, zero static pill capsules around dates/categories (use clean inline ` · ` separated text), zero ghost watermarks.

### 3.5 Core Component Grammar
- **Iconography:** Lucide `1.75px` stroke exclusively across navigation, buttons, tabs, empty states, and KPI markers (`16px` inline, `18px–20px` headers). Raw emojis (`⚔️`, `✦`, `◆`, `😴`) are **removed from UI chrome** and mapped to clean category Lucide icons (`Moon`, `Dumbbell`, `BookOpen`, `Droplets`, `Briefcase`, `Compass`), preserving user-entered labels and optional avatar emblems cleanly.
- **Buttons:**
  - **Primary (`.sv-btn-primary`):** Solid-to-calibrated subtle linear accent fill, crisp `1px` top/outer accent highlight, `min-h-[44px]`, `px-5 py-2.5`, `rounded-xl`, `whitespace-nowrap`. Strictly **1 primary CTA per decision context**.
  - **Secondary (`.sv-btn-secondary`):** Neutral elevated-2 fill, `1px` hairline border, `min-h-[44px]`.
  - **Ghost (`.sv-btn-ghost`):** Transparent until hover, `min-h-[44px]`.
  - **Danger (`.sv-btn-danger`):** Muted crimson outline by default on list rows (`Delete`), solid crimson inside `<ConfirmModal>` confirmation trigger.
- **Inputs & Forms:** `min-h-[44px]` (`font-size: 16px` on touch devices to prevent Safari zoom), explicit `<label>` above every control, inline live validation messages paired with icon + error border (`--status-danger`), distinct `:focus-visible` `2px` ring.
- **Unified Overlay System (`src/components/ui/Dialog.tsx`):** Single React Portal overlay architecture with standardized `z-index` tokens (`z-bar: 30`, `z-nav: 40`, `z-drawer: 60`, `z-modal: 80`, `z-toast: 100`), body scroll lock, Escape close, **roving keyboard focus trap (`Tab` / `Shift+Tab`)**, and automatic focus restoration to the trigger element on close.
- **Tabs & Segmented Controls:** Horizontal scrollable or clean segmented tracks with `role="tablist"`, `role="tab"`, `aria-selected`, `ArrowLeft`/`ArrowRight` roving keyboard support, and `min-h-[44px]` touch compliance.
- **Tooltips & Data Visualization:** Recharts charts read CSS variables (`--accent-500`, `--accent-sec-400`, `--ink-muted`, `--bg-elevated-1`) via CSS custom properties so tooltips and gridlines match all 8 themes.
- **Empty, Loading, Error & Success States:** Every async or filterable view implements tailored skeletons (matching layout geometry), contextual Empty States with a direct single primary CTA, inline retryable Error Banners, and non-blocking top-right / safe-area Toasts (max 3 stacked).

---

## 4. Experience A — Public Explanation Website (`LandingPage`)

### Structural & Narrative Overhaul
Replaces the current 8-section stacked feature-card catalog (which suffers from duplicate `{mod.headline}` headings, 1.26 MB JPEGs, and a 7/8 incomplete preview) with a **focused, 6-chapter editorial product presentation**:

1. **Top Navigation Bar (Strict 3-Zone Contract):**
   - Left: Clean `STRYVEN` typographic wordmark + geometric monolith emblem (`whitespace-nowrap`, zero tagline/pill clutter).
   - Center (`hidden lg:flex`): 4 concise single-line anchor links (`System`, `Modules`, `Progression`, `FAQ`).
   - Right: Subtle `Sign In` text link + 1 primary CTA (`Enter System`). Mobile `< lg` collapses cleanly into a focused menu trigger opening a focus-trapped full-height navigation sheet.
2. **Chapter 1 — Above-the-Fold Command Hero:**
   - Asymmetric split (`12`-col grid, `items-stretch`): Left side presents a razor-sharp `clamp` headline (*"Structure your discipline. Measure every ascent."*), crisp 2-sentence explanation of what STRYVEN solves, and a single dominant CTA (`Create Hunter Account`) + subtle secondary text action (`Explore Interactive Console`). Right side houses an **optimized (`< 160 KB WebP`) dark architectural centerpiece** framed cleanly with subtle directional lighting—no competing stat chips floating over the headline.
   - Immediately below hero split: **Single 4-metric truth strip** stating deterministic facts directly from the codebase (`20 Verified Hunter Ranks`, `6-Day Training Architecture`, `10,000 Daily XP Cap`, `Calendar-Verified Streaks`).
3. **Chapter 2 — The Problem & The Execution Loop ("How STRYVEN Works"):**
   - Visualizes the 4-stage daily cadence (**Commit -> Execute -> Verify -> Ascend**) using a connected horizontal timeline on desktop and clean vertical sequence on mobile, clearly illustrating anti-inflation rules (0–200 XP cap, one-way daily confirmation, 30s training minimum, Streak Shield rollover protection).
4. **Chapter 3 — Complete 8-Module Interactive Console (`LandingPreview` Redesign):**
   - Upgrades the interactive preview into an authentic **8-tab live workstation showcase** representing **all 8 authenticated pages** (fixing the Settings omission): `Dashboard`, `Quests`, `Training`, `Evolution`, `Challenges`, `Leaderboard`, `Profile`, `Settings`.
   - Eliminates the duplicate `{mod.headline}` text bug and the repetitive 8-card wall by presenting one deep, interactive OS frame + concise capability breakdown beside the active tab—letting visitors click through real rank math, 6-day training structure, streak calendar logic, and theme previews directly on the landing page.
5. **Chapter 4 — The 20-Rank Ladder & Honest Attribute Model:**
   - Interactive 20-rank horizontal/grid progression explorer (`E-Rank` through `The System Overlord`) paired side-by-side with the Attribute Architecture card explaining how Strength, Endurance, Discipline, Consistency, and Throughput are calculated strictly from real logs.
6. **Chapter 5 — Integrity Principles & Interactive FAQ + Quiet Footer:**
   - Concise 3-column Trust & Privacy block (Server-authoritative XP, Real opt-in Leaderboard with instant row removal, Local/PWA offline resilience) adjacent to the accessible `<button>` accordion FAQ (refining 13 items into clean scannable categories).
   - Final crisp Conversion Band + Quiet Footer (`STRYVEN`, links to sections + Sign In/Sign Up, version `2.1.1`).

---

## 5. Experience B — Authentication Website (`Auth` & `ResetPassword`)

### Architectural Split & Visual Consistency
Moves away from a plain centered box to a **purpose-built 2-column Obsidian Gateway** on `lg+` (and clean focal vertical flow on mobile/tablet) sharing the exact design tokens of the main app:

- **Left Gateway Panel (Desktop `lg:col-span-5`):** Editorial identity anchor showing the `STRYVEN` crest, calm atmospheric radial field, 3 concise truth statements (*Server-verified progression*, *Cross-device cloud & offline resilience*, *Zero paywalls across all 8 modules*), and a clean visual Rank progression motif. Back link (`← Return to overview`) cleanly positioned at top-left (`44px` hit target).
- **Right Authentication Console (`lg:col-span-7`):**
  - Clean segmented mode switcher (`Sign In` | `Create Account`) with keyboard arrow navigation and smooth crossfade (`160ms`).
  - **Login View:** Email, Password (show/hide toggle at `44x44px`), `Stay signed in` persistent storage checkbox, `Forgot password?` inline trigger opening focus-trapped recovery Dialog, and conditional Google OAuth button (only rendered when `/auth/v1/settings` reports Google active—zero unapproved auth providers added).
  - **Signup View:** Hunter Codename (`3–20` chars, live character hint + duplicate-resolution reassurance), Email, **Password (`>= 8` characters enforced consistently across Signup & ResetPassword)** with clean 4-bar strength meter (`Weak`, `Fair`, `Strong`, `Very Strong`), Confirm Password with live match state.
  - **Password Recovery & Reset (`?reset=1`):** Recovery modal validates email cleanly before submission and blocks safely with clear offline guidance when cloud is unconfigured. Standalone `ResetPassword` view adopts the identical gateway styling, 8+ char rule, inline match validation, loading spinner state, and explicit `Enter Workspace` handoff.
  - **Offline Local Mode Notice:** When Supabase env vars are omitted, renders an honest contextual banner explaining local device persistence without breaking sign-in or signup.

---

## 6. Experience C — Authenticated Application (Shell, Onboarding & All 8 Screens)

### 6.1 Global Application Shell & Navigation
- **Desktop Sidebar (`>= 1024px`):** Refactored collapsible left rail (`248px` expanded / `72px` collapsed) with clean `1px` right hairline, grouped navigation clarity (Core Loop: `Dashboard`, `Quests`, `Training`, `Evolution` — separated by a subtle hairline from Compete & Identity: `Challenges`, `Leaderboard`, `Hunter Profile` — pinned bottom: `Settings`, compact User Crest readout, and `Sign Out`). All nav items use monochrome Lucide icons + single-line labels (`whitespace-nowrap`) with an architectural active left-edge pill-free bar (`2px` subtle accent indicator inside button track, never thick `border-l-4` cards).
- **Desktop Contextual Top Bar (`h-14`):** Replaces `SystemStatusBar`'s `1s` re-rendering clock with a clean breadcrumb (`Module / Context`), **minute-aligned static clock** (re-renders at most once per minute), compact Profile quick-jump, and **single intentional Settings link** (removing the redundant duplicate Bell/Settings double-button illusion until real push notifications exist—while preserving notification status clarity inside Settings).
- **Mobile Shell (`< 1024px`, `<= 15%` viewport height cap):**
  - Top Bar (`48px`): Brand mark + current view title + `All Modules` drawer trigger (`44x44px`).
  - Bottom Thumb-Zone Bar (`60px + env(safe-area-inset-bottom)`): 5 primary destinations (`Home`, `Quests`, `Training`, `Evolution`, `More`), all icons crisp with `12px` labels and `>=44px` hitboxes. `More` opens a focus-trapped bottom sheet with drag handle (`Challenges`, `Leaderboard`, `Hunter Profile`, `Settings`, and `Sign Out`).
  - `ToastContainer` offsets cleanly above mobile bottom nav (`bottom-20 sm:top-16 sm:right-5`).

### 6.2 Optional First-Run Onboarding Experience ("System Awakening")
Addresses the critical cold-start UX gap without delaying experienced users or altering database schemas:
- **Trigger Condition:** Shown strictly once per newly created account when `xp === 0 && history.length === 0 && workoutSessions.length === 0` AND `!localStorage.getItem('stryven-onboarding-done-<userId>')` (bypassed automatically if `?autostart=1` is present).
- **3 Concise Skippable Steps (Drawer/Modal Wizard, `Skip setup` always visible):**
  1. **Identity & Theme:** Confirm/adjust Hunter Codename + pick one of the 8 live themes (instantly previews on the workspace behind the modal) via `updateProfile`.
  2. **Core Routine Calibration:** Review the 7 default `CORE_TASKS` with quick toggle switches (`enabled`) so new users disable non-applicable defaults immediately instead of failing them.
  3. **6-Day Split Labels:** Pick a quick preset template (`Push / Pull / Legs`, `Upper / Lower / Athletic`, or `Custom Blank`) that populates local day labels (`Day 1`–`Day 6`) cleanly without inventing fake workout history.

### 6.3 Page-by-Page Architectural Blueprint

1. **Dashboard (`?view=dashboard`) — *Tactical Command Deck***
   - **Purpose:** Instant daily situational awareness + 1-click launch into action, eliminating the 4x KPI repetition of the current layout.
   - **Composition:**
     - **Hero Command Strip (Full Width, 12-col split):** Left = Avatar + Codename + Rank Crest + Next Rank XP bar + 2 clear quick actions (`Start Training`, `Open Quests`); Right = Daily Execution Ring (Quests Done Today) + Daily XP Cap meter + Current Streak with Shield count + isolated leaf `<ResetCountdown />` (re-renders only its own 80px text node per second!).
     - **Primary Execution Split (7 / 5 cols):** Left = **Today's Action Queue** (all enabled pending quests prioritized cleanly at top, toggleable in 1 tap with category Lucide icons); Right = **Training & Next Boss Focus** (today's active split day preview + next active Daily Challenge / Boss progress).
     - **Momentum Strip (Full Width):** Lightweight custom SVG 14-day XP sparkline/bar strip (keeping heavy `recharts` out of the initial Dashboard bundle!) paired cleanly beside the 4 core derived Attributes (`Strength`, `Endurance`, `Discipline`, `Consistency`) + Rotating Daily Reflection Quote + Last 4 Activity Logs.

2. **Quests (`?view=quests`) — *Mission Protocol Ledger***
   - **Purpose:** Structured creation, ordering, filtering, and one-way confirmation of daily obligations.
   - **Composition:**
     - **Top Execution Bar:** Combined daily progress % + Daily XP Cap gauge + segmented filter track (`All`, `Pending`, `Completed`) with arrow-key support.
     - **2-Column Ledger on Desktop (`xl:grid-cols-12`, 7 Main / 5 Extra) -> Stacked on Mobile:**
       - **Main Quests (`<= 20`):** Structured table-like rows (`min-h-[56px]`) showing Category Lucide icon (`Body`, `Mind`, `Spirit`, `Work`), label + optional description subtitle, XP reward (`server-locked` tooltip/hint on core defaults), **up/down reorder buttons (`reorderMainTask`)**, `Edit` button, and **`Delete` button triggering `<ConfirmModal danger />`** (fixing the unsafe instant-delete bug).
       - **Extra Quests (`<= 15`):** Clean personal objective list with custom XP (`0–100`), edit modal, and delete confirmation.
     - **Create / Edit Quest Dialog:** Replaces raw modal with unified `<Dialog>`, adding category selector (`body | mind | spirit | work`) and optional description field already supported in `MainTask` type!

3. **Training (`?view=workout`) — *Focused Session Chamber***
   - **Purpose:** Distraction-free workout execution, timing, set/rep logging, and split editing.
   - **Composition:**
     - **6-Day Split Ribbon:** Clean segmented selector (`Day 1`–`Day 6`) with inline rename and safe day-reset confirmation (`<ConfirmModal>`).
     - **Dedicated Focus Timer Deck (Top Focal Anchor):** High-contrast tabular Workout Clock (`00:00:00`) paired with Start/Pause/Finish & Save CTA (`>= 30s` minimum eligibility clearly communicated before saving) alongside integrated Rest Timer (`30s`, `60s`, `90s`, `120s`, `180s` presets) and an optional **Focus Mode toggle** that dims surrounding navigation chrome during an active set!
     - **Exercise Workspace (3 Clean Sections: Stretching / Main / Plyometric):** Clean row anatomy—Exercise thumbnail (optional, crisp rounded-lg) or category icon, title, target `Sets x Reps`, inline `Actual Sets` / `Actual Reps` stepper/inputs (`>= 44px` tap targets on mobile), 1-tap `Complete` toggle, and edit/delete triggers.
     - **Session History Slide-Over / Drawer:** Clean recent sessions table/cards opening the unified `<Dialog>` per-exercise breakdown. Eliminates the dead `ALL_CHAPTERS` story bridge coupling unless needed locally, preserving `save_workout_session` RPC identically.

4. **Evolution (`?view=evolution`) — *Longitudinal Intelligence Studio***
   - **Purpose:** Deep analysis of verified historical performance, skill progression, and rank trajectory.
   - **Composition:** Sub-navigation tabs (`Analytics`, `Attributes`, `Skill Tree`, `Timeline`):
     - **Analytics:** Lazy-loaded `Recharts` 4-panel studio (`7D`/`14D`/`30D`) using fully theme-matched CSS variables (`--accent-500`, `--accent-sec-400`, clean translucent tooltips) + synchronized **Daily Log & Reflection Inspector** (`<input type="date">` styled consistently across all themes).
     - **Attributes:** Structured diagnostic grid clearly separating **5 Verified Metrics** (`Strength`, `Endurance`, `Discipline`, `Consistency`, `Throughput`) from **3 Unmeasured Metrics** (`Mobility`, `Flexibility`, `Focus / Learning`) without faking data.
     - **Skill Tree:** **True connected spatial branch layout**—each of the 6 branches renders Tier 1 -> Tier 2 -> Tier 3 nodes joined by vertical/horizontal SVG/CSS dependency connectors (lit in accent/emerald when unlocked, muted dashed when locked) alongside the sticky Node Detail Inspector.
     - **Timeline:** 28-day rolling consistency heatmap calendar with accessible `12px` weekday/date text + **Full 20-Rank Ladder** (fixing the `RANKS.slice(0, 10)` truncation!) grouped across 4 Progression Epochs (`Initiate`, `Awakened`, `Vanguard`, `Monarch`) + chronological activity stream.

5. **Challenges (`?view=challenges`) — *Trials & Honors Board***
   - **Purpose:** Structured short-term targets and multi-stage prestige trials.
   - **Composition:** Segmented filter (`All`, `Daily`, `Weekly`, `Boss Trials`, `Milestones`) with distinct spatial treatments per tier:
     - **Daily & Weekly Strips:** Compact tactical cards highlighting exact remaining requirement delta (`e.g. 2/3 sessions remaining`) and bright Sovereign Gold border/CTA only when `Claimable`.
     - **Boss Trials Showcase:** Full-width 2-column high-impact trial dossiers showing multi-requirement sub-progress bars, XP reward, and exact gear unlock previews (`Title`, `Frame`, `Badge`).
     - **Milestone Honors Matrix:** Clean 3-column achievement wall with subtle earned checkmark badges.

6. **Leaderboard (`?view=leaderboard`) — *Competitive Standings Arena***
   - **Purpose:** Real, opt-in competitive standings across All-Time XP, ISO Weekly XP, and Streak Leaders.
   - **Composition:**
     - **Standing Control Bar:** Current User summary + `PUBLIC / HIDDEN` explicit text badge + 1-click `Hide Me / Show Me` privacy toggle + `Sync My Rank` & `Refresh`.
     - **Architectural Top 3 Podium:** Stepped 3-column visual podium on desktop (`#1` elevated center, `#2` left, `#3` right) / clean ranked stack on mobile with rank crest + aura glow.
     - **Standings Table / Adaptive Cards:** Desktop table cleanly transitions at `lg` (`1024px`, preventing 7-column squishing on 768px tablets!) while `< 1024px` renders crisp mobile standing cards (`#Rank`, Avatar, Name, Tier, Primary Metric), with 10-per-page pagination and honest offline/schema notices.

7. **Hunter Profile (`?view=profile`) — *Identity & Loadout Dossier***
   - **Purpose:** Personal dossier, direct portrait/identity editing, claimable rank rewards, and earned cosmetic loadout.
   - **Composition:**
     - **Identity Dossier Header:** Full-bleed gradient banner (using calibrated theme + chosen banner hue), crisp portrait upload (`<= 2MB` JPG/PNG/WebP/GIF) + **inline quick-edit controls for Hunter Codename, Avatar Emblem, and Name Color** (resolving the current Profile-vs-Settings split!), Rank Crest, Level, and XP bar.
     - **Claimable Rank Rewards Queue:** Highlighted Sovereign Gold strip only when unclaimed rank rewards exist.
     - **Earned Loadout Rack:** 3-column interactive locker (`Titles`, `Avatar Frames`, `Rank Auras`) with live preview feedback on the dossier header above.
     - **Records & Honors:** Verified attribute summary + Recent 6 daily records + Earned Badge gallery + Account tenure footer.

8. **Settings (`?view=settings`) — *System Control Center***
   - **Purpose:** Clean, honest configuration across 7 focused categories.
   - **Composition:** Master-detail layout (`220px` left category list on desktop / scrollable category pills on mobile) decomposed into 7 modular sub-panels (`Appearance`, `Personalization`, `Account & Sync`, `Privacy & Security`, `Audio & Reminders`, `Accessibility`, `App & Data`):
     - **Fixes Applied:** Background Blur slider accurately reflects the real `0–4px` GPU-safe range (or exposes `0–12px` matched cleanly to `Background.tsx` with `overflow-hidden` bleed prevention); `Notifications` panel clearly distinguishes **System WebAudio SFX** (real working audio) from **Routine Reminder Flags** (explicitly labeled as synced preference indicators with honest copy, inventing zero fake push claims); `App & Data` dynamically displays synced app version (`2.1.1`) and safe storage health.

---

## 7. Motion & Interaction Language

- **Timing Hierarchy:**
  - `120ms` (`cubic-bezier(0.16, 1, 0.3, 1)`): Hover states, button active press (`scale(0.985)`), focus rings, quest row state highlight.
  - `180ms` (`cubic-bezier(0.16, 1, 0.3, 1)`): Tab crossfades, dropdowns, tooltip reveal, theme variable background interpolation.
  - `240ms–280ms` (`cubic-bezier(0.22, 1, 0.36, 1)`): `<Dialog>` scale+fade entry (`scale(0.97) -> 1`, `opacity 0 -> 1`), mobile `<Drawer>` slide-up (`translateY(16px) -> 0`).
  - `450ms` (`ease-out`): XP bar fill width / SVG stroke-dashoffset transitions (`transform: scaleX(...)` preferred on linear meters to keep compositor-only!).
- **Ceremonial Feedback Rules:**
  - Quest completion triggers subtle check spring + WebAudio `task` chime (`sound.ts`).
  - Rank-up or Boss Clear triggers brief radial crest glow pulse (`<= 600ms`) + Toast reward banner (and either wires lightweight CSS `<Confetti />` strictly for Rank-Up / Boss Clear OR removes dead `Confetti.tsx` entirely—decided cleanly in Implementation Plan).
- **Performance & Accessibility Guardrails:**
  - **Only animate `transform` and `opacity`**. Never transition `width`, `height`, `padding`, `left`, or `top` on continuous interactions (note: desktop sidebar collapse transitions padding smoothly once on explicit click or moves to `transform` drawer).
  - Both `[data-reduced-motion="true"]` and `@media (prefers-reduced-motion: reduce)` immediately clamp all durations to `0.01ms` and disable splash progress animation (`SplashScreen` exits immediately or skips visual sweep).

---

## 8. Accessibility, Responsive & Visual Quality Standards

- **WCAG AA Compliance:** Minimum `4.5:1` contrast for all body/muted text and `3:1` for large headings/UI borders across **all 8 themes** plus enhanced `data-high-contrast="true"` overrides.
- **Zero-Defect Touch & Viewport Compliance:** `min-h-[44px] min-w-[44px]` across every interactive button, icon button, swatch, tab, and close trigger; `env(safe-area-inset-top/bottom)` integrated into sticky header/bottom nav/toast positioning; aggregate mobile sticky bars strictly `<= 15%` viewport height (`108px` on `844px` iPhone).
- **Keyboard Operability:** Complete `Tab` order, roving arrow keys on all `tablist` components (`LandingPreview`, `Missions`, `Evolution`, `Challenges`, `Leaderboard`, `Settings`), mandatory focus trapping + `Escape` close + focus return in `<Dialog>` and `<Drawer>`.
- **Zero-Broken-Image Policy:** Every `<img>` (hero asset, avatar portrait, exercise thumbnail) carries explicit `alt`, `referrerPolicy="no-referrer"`, and a clean CSS/SVG gradient fallback container if offline or load fails.
