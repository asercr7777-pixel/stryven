import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  Flame,
  Menu,
  Shield,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import heroHunterImg from '../assets/images/stryven_hero_hunter.webp';
import evolutionMonolithImg from '../assets/images/stryven_evolution_monolith.webp';
import { RANKS } from '../data/ranks';
import {
  ECOSYSTEM_MODULES,
  LANDING_FAQS,
  TRACKED_ATTRIBUTES,
  VALUE_PILLARS,
  WORKFLOW_STEPS,
  XP_RULES,
} from '../data/landing';
import { RankBadge } from '../components/ui/RankBadge';
import { Drawer } from '../components/ui/Drawer';
import { LandingPreview } from '../components/landing/LandingPreview';
import { RankExplorer } from '../components/landing/RankExplorer';

interface LandingPageProps {
  onStartAuth: (mode: 'login' | 'signup') => void;
}

const NAV_LINKS = [
  { href: '#about', label: 'System' },
  { href: '#preview', label: 'Console' },
  { href: '#ecosystem', label: 'Modules' },
  { href: '#progression', label: 'Progression' },
  { href: '#faq', label: 'FAQ' },
];

export function LandingPage({ onStartAuth }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [monolithImgFailed, setMonolithImgFailed] = useState(false);

  const scrollToSection = (href: string) => {
    setMobileMenuOpen(false);
    const id = href.replace(/^#/, '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div id="top" className="relative z-10 min-h-[100dvh] bg-canvas text-ink-100">
      {/* Sticky 3-Zone Obsidian Navigation Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/[0.09] bg-canvas/94 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#top');
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-ink-100 hover:opacity-90 transition"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.18] bg-elevated2 text-accent-400">
              <Shield size={16} />
            </span>
            <span className="font-display text-lg font-bold tracking-[0.18em]">STRYVEN</span>
          </a>

          <nav aria-label="Public page navigation" className="hidden lg:flex items-center gap-8">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="text-sm font-medium text-ink-300 hover:text-ink-100 transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onStartAuth('login')}
              className="hidden sm:inline-flex items-center min-h-[44px] px-2.5 text-sm font-medium text-ink-300 hover:text-ink-100 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onStartAuth('signup')}
              className="btn-primary px-4 text-xs uppercase tracking-wider whitespace-nowrap shrink-0"
            >
              Enter System
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.14] text-ink-200 hover:bg-white/[0.05]"
            >
              <Menu size={18} />
            </button>
          </div>
        </div>
      </header>

      <Drawer open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} title="Navigation">
        <nav aria-label="Mobile sections" className="grid grid-cols-1 gap-1 mb-4">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection(link.href);
              }}
              className="flex items-center min-h-[44px] rounded-md px-3 text-sm font-medium text-ink-200 hover:bg-white/[0.05] hover:text-ink-100"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onStartAuth('login');
            }}
            className="btn-ghost text-xs"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onStartAuth('signup');
            }}
            className="btn-primary text-xs"
          >
            Enter System
          </button>
        </div>
      </Drawer>

      {/* CHAPTER 1: FULL-BLEED OBSIDIAN HERO STAGE (No Floating Box Container) */}
      <section aria-labelledby="hero-heading" className="relative overflow-hidden border-b border-white/[0.1] bg-ink-950">
        {/* Background Atmospheric Artwork Bleed (Desktop Right Half, Blended Seamless Scrim) */}
        <div className="pointer-events-none absolute inset-0 lg:left-[38%]">
          {!heroImgFailed ? (
            <img
              src={heroHunterImg}
              alt="Lone disciplined athlete standing inside STRYVEN dark obsidian training chamber"
              width={1200}
              height={670}
              decoding="async"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover object-center opacity-50 lg:opacity-90"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-ink-900">
              <Shield size={56} className="text-accent-400/30" />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/80 to-ink-950/25"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/55"
          />
        </div>

        <div className="relative mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 pt-14 pb-12 sm:pt-20 sm:pb-16 lg:pt-24 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-end gap-10">
            <div className="lg:col-span-7 space-y-6">
              <div className="flex items-center gap-3 text-xs font-mono text-accent-sec-400">
                <span className="h-[1px] w-7 bg-accent-sec-400/70" aria-hidden="true" />
                <span className="uppercase tracking-[0.18em]">Personal Development Operating System</span>
              </div>

              <h1
                id="hero-heading"
                className="font-display font-bold tracking-[-0.025em] text-ink-100 leading-[1.02] text-balance"
                style={{ fontSize: 'clamp(2.4rem, 4.6vw, 4.1rem)' }}
              >
                Structure your discipline. Measure every ascent.
              </h1>

              <p className="text-sm sm:text-base lg:text-lg leading-relaxed text-ink-300 max-w-xl">
                STRYVEN transforms daily non-negotiables, structured six-day strength splits, and calendar-verified streaks into deterministic XP and twenty Hunter Ranks.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onStartAuth('signup')}
                  className="btn-primary px-6 text-xs sm:text-sm uppercase tracking-wider font-bold whitespace-nowrap shrink-0"
                >
                  <span>Start Your Journey</span>
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('#preview')}
                  className="btn-ghost px-5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  <span>Inspect Live Console</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex lg:justify-end">
              <div className="border-l-2 border-accent-400/70 pl-4 py-1 space-y-2 max-w-xs">
                <RankBadge rank={RANKS[0]} size="sm" />
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink-300">
                  E-Rank to System Overlord
                </p>
                <p className="text-xs text-ink-400 leading-relaxed">
                  Server-verified XP guardrails · Cloud &amp; offline PWA continuity.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Continuous Full-Bleed Architectural Spec Strip */}
        <div className="relative border-t border-white/[0.1] bg-ink-950/88 backdrop-blur-sm">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
            <SpecCell label="Progression Ladder" value="20 Ranks" detail="E-Rank to System Overlord" />
            <SpecCell label="Workspace" value="7 Modules" detail="Unified command operating system" />
            <SpecCell label="Training Split" value="6-Day Plan" detail="Live timers, sets, reps & history" />
            <SpecCell label="XP Guardrail" value="10,000 XP" detail="Hard daily progression ceiling" />
          </div>
        </div>
      </section>

      <main>
        {/* CHAPTER 2: ARCHITECTURAL PLATFORM BRIEF + 3-STEP HORIZONTAL SEQUENCE */}
        <section id="about" aria-labelledby="about-heading" className="scroll-mt-20 border-b border-white/[0.08] bg-elevated1/35">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 py-14 sm:py-20 space-y-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
              <div className="lg:col-span-5 relative aspect-[4/3] rounded-md overflow-hidden border border-white/[0.1] bg-ink-950">
                {!monolithImgFailed ? (
                  <img
                    src={evolutionMonolithImg}
                    alt="Sculpted obsidian progression prism and metallic training rings on slate stone"
                    width={1000}
                    height={747}
                    loading="lazy"
                    decoding="async"
                    onError={() => setMonolithImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-ink-900">
                    <Target size={36} className="text-accent-400" />
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-3">
                  <p className="eyebrow-label text-accent-400">System Architecture</p>
                  <h2
                    id="about-heading"
                    className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance"
                  >
                    More than a habit checklist. A structured progression engine.
                  </h2>
                  <p className="text-sm sm:text-base leading-relaxed text-ink-300 max-w-2xl">
                    STRYVEN replaces fleeting motivation with repeatable daily execution: lock commitments once per calendar day, log timed strength splits, and audit long-term analytics across real streak history.
                  </p>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 pt-5 border-t border-white/[0.08]">
                  {[
                    'Build discipline through daily quests',
                    'Develop strength via a 6-day split',
                    'Protect streaks with calendar logic',
                    'Inspect real 7 / 14 / 30-day metrics',
                    'Climb 20 deterministic Hunter Ranks',
                    'Compete cleanly on verified standings',
                  ].map((goal) => (
                    <li key={goal} className="flex items-start gap-2.5 text-xs sm:text-sm text-ink-200">
                      <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                      <span>{goal}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] border-t border-white/[0.08] pt-8 md:pt-10">
              {WORKFLOW_STEPS.map((item) => (
                <article key={item.step} className="py-4 md:py-0 md:px-7 first:md:pl-0 last:md:pr-0 space-y-2.5">
                  <span className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent-sec-400 block">
                    {item.step}
                  </span>
                  <h3 className="font-display text-xl font-bold text-ink-100">{item.title}</h3>
                  <p className="text-sm text-ink-300 leading-relaxed">{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 3: DESKTOP WORKSTATION SHOWCASE (ALL 7 MODULES) */}
        <section id="preview" aria-labelledby="preview-heading" className="scroll-mt-20 mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 py-14 sm:py-20 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="eyebrow-label text-accent-sec-400">Obsidian Console Preview</p>
              <h2
                id="preview-heading"
                className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance"
              >
                Inspect every module inside the real workspace frame.
              </h2>
            </div>
            <p className="text-sm text-ink-400 max-w-md">
              Switch through all seven authenticated sections directly using real rank tables, quests, and split templates.
            </p>
          </div>
          <LandingPreview />
        </section>

        {/* CHAPTER 4: ECOSYSTEM DIRECTORY */}
        <section id="ecosystem" aria-labelledby="ecosystem-heading" className="scroll-mt-20 border-y border-white/[0.08] bg-elevated1/25">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 py-14 sm:py-20 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.1] pb-6">
              <div className="max-w-2xl space-y-2">
                <p className="eyebrow-label text-accent-400">Complete Ecosystem · Seven Modules</p>
                <h2
                  id="ecosystem-heading"
                  className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance"
                >
                  Focused surfaces built for one clear purpose.
                </h2>
              </div>
              <p className="text-sm text-ink-400 max-w-md leading-relaxed">
                Zero duplicate panels or empty telemetry walls—every module earns its place.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 border border-white/[0.08] rounded-md bg-ink-950/60">
              {ECOSYSTEM_MODULES.map((mod, idx) => {
                const isLastOdd = idx === ECOSYSTEM_MODULES.length - 1 && ECOSYSTEM_MODULES.length % 2 === 1;
                const hasBottomBorder = idx < ECOSYSTEM_MODULES.length - 1;
                return (
                  <article
                    key={mod.id}
                    className={`p-6 sm:p-7 flex flex-col justify-between gap-5 border-white/[0.08] ${
                      isLastOdd ? 'md:col-span-2' : idx % 2 === 0 ? 'md:border-r' : ''
                    } ${hasBottomBorder ? 'border-b' : ''}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span className="font-semibold text-accent-sec-400 uppercase tracking-[0.14em]">
                          {mod.number} · {mod.title}
                        </span>
                        <span className="text-ink-500">Module</span>
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-ink-100">{mod.headline}</h3>
                      <p className="text-xs sm:text-sm leading-relaxed text-ink-300">{mod.description}</p>
                    </div>

                    <ul className={`grid grid-cols-1 sm:grid-cols-2 ${isLastOdd ? 'lg:grid-cols-3' : ''} gap-x-4 gap-y-2 pt-3 border-t border-white/[0.07]`}>
                      {mod.capabilities.map((cap) => (
                        <li key={cap} className="flex items-start gap-2 text-xs text-ink-300">
                          <span className="mt-1.5 h-1 w-1 shrink-0 bg-accent-400" aria-hidden="true" />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-t border-white/[0.08] pt-6">
              {VALUE_PILLARS.map((pillar) => (
                <div key={pillar.title} className="py-4 sm:py-2 sm:px-6 first:sm:pl-0 last:sm:pr-0 space-y-1.5">
                  <h3 className="font-display text-base font-bold text-ink-100">{pillar.title}</h3>
                  <p className="text-xs sm:text-sm text-ink-400 leading-relaxed">{pillar.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 5: DETERMINISTIC PROGRESSION, STREAKS, 20-RANK ATLAS & ATTRIBUTES */}
        <section id="progression" aria-labelledby="progression-heading" className="scroll-mt-20 mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 py-14 sm:py-20 space-y-10">
          <div className="max-w-3xl space-y-2">
            <p className="eyebrow-label text-accent-400">Deterministic Progression</p>
            <h2
              id="progression-heading"
              className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance"
            >
              Transparent formulas across XP, streaks, and ranks.
            </h2>
            <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
              Every gain is enforced by strict daily ceilings, calendar verification, and canonical thresholds.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 border border-white/[0.1] rounded-md bg-elevated1/45 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.09]">
            <article className="lg:col-span-7 p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="eyebrow-label text-accent-400">XP System</span>
                  <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Verified Reward Rules</h3>
                </div>
                <Zap size={19} className="text-accent-400 shrink-0" />
              </div>

              <div className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
                {XP_RULES.map((item) => (
                  <div key={item.source} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <strong className="text-sm font-semibold text-ink-100 block">{item.source}</strong>
                      <p className="text-xs text-ink-400 leading-relaxed mt-0.5">{item.rule}</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-accent-sec-400 tabular-nums shrink-0">
                      {item.reward}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            <article className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="eyebrow-label text-accent-sec-400">Streak System</span>
                    <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Calendar Continuity</h3>
                  </div>
                  <Flame size={19} className="text-accent-400 shrink-0" />
                </div>
                <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
                  Consistency grows strictly from completed qualifying activity—simply opening the app never advances your streak.
                </p>

                <dl className="divide-y divide-white/[0.08] border-t border-white/[0.08] text-xs">
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Current Streak</dt>
                    <dd className="text-ink-400 text-right">Consecutive calendar days with 1+ action</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Longest Streak</dt>
                    <dd className="text-ink-400 text-right">Verified all-time peak</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Streak Shields</dt>
                    <dd className="text-ink-400 text-right">Automatic 1-day gap protection</dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center gap-2 text-xs text-ink-400 pt-3 border-t border-white/[0.08]">
                <CalendarDays size={15} className="text-accent-sec-400 shrink-0" />
                <span>Same-day duplicate completions never double-increment your streak.</span>
              </div>
            </article>
          </div>

          <RankExplorer />

          <article className="border-y border-white/[0.09] py-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="eyebrow-label text-accent-sec-400">Hunter Attributes</span>
                <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Five Measured Performance Pillars</h3>
              </div>
              <TrendingUp size={19} className="text-accent-sec-400 shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] border-t border-white/[0.08]">
              {TRACKED_ATTRIBUTES.map((attr) => (
                <div key={attr.name} className="pt-4 pb-2 lg:py-4 lg:px-5 first:lg:pl-0 last:lg:pr-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-display text-sm font-bold text-ink-100">{attr.name}</strong>
                    <span className="font-mono text-xs text-accent-sec-400">{attr.status}</span>
                  </div>
                  <p className="text-xs text-ink-400 leading-relaxed">{attr.source}</p>
                </div>
              ))}
            </div>
          </article>
        </section>

        {/* CHAPTER 6: EDITORIAL FAQ ACCORDION + FULL-WIDTH CLOSING CONVERSION BAND */}
        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 border-t border-white/[0.08] bg-elevated1/30">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-3">
              <p className="eyebrow-label text-accent-400">Frequently Asked Questions</p>
              <h2
                id="faq-heading"
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 text-balance"
              >
                Clear answers about how STRYVEN operates.
              </h2>
              <p className="text-xs sm:text-sm text-ink-400 leading-relaxed">
                Straightforward documentation covering XP caps, streak shields, six-day training splits, and cloud privacy.
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {LANDING_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-4 sm:py-5 text-left min-h-[52px]"
                    >
                      <span className="font-display text-sm sm:text-base font-bold text-ink-100">
                        {String(idx + 1).padStart(2, '0')}. {item.question}
                      </span>
                      <ChevronDown
                        size={18}
                        className={`shrink-0 text-ink-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-accent-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-5 pr-6 text-xs sm:text-sm leading-relaxed text-ink-300">{item.answer}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Full-Bleed Closing Conversion Band */}
        <section
          aria-labelledby="final-cta-heading"
          className="border-t border-white/[0.1] bg-gradient-to-b from-elevated1/60 to-ink-950 py-16 sm:py-24 px-4 sm:px-6 text-center"
        >
          <div className="mx-auto max-w-2xl space-y-5">
            <p className="eyebrow-label text-accent-sec-400">Begin Execution</p>
            <h2
              id="final-cta-heading"
              className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-ink-100 text-balance"
            >
              Your next evolution starts with day one.
            </h2>
            <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
              Establish non-negotiable daily discipline, follow a real six-day strength schedule, and track every milestone.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onStartAuth('signup')}
                className="btn-primary px-6 text-xs sm:text-sm uppercase tracking-wider font-bold whitespace-nowrap shrink-0"
              >
                <span>Create Account</span>
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => onStartAuth('login')}
                className="btn-ghost px-6 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <span>Sign In</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.09] bg-canvas">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-10 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-400">
          <div className="flex items-center gap-2.5">
            <Dumbbell size={15} className="text-accent-400 shrink-0" aria-hidden="true" />
            <span className="font-display font-bold tracking-[0.16em] text-ink-200">STRYVEN</span>
            <span className="text-ink-600" aria-hidden="true">·</span>
            <span>Personal Hunter Operating System</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="hover:text-ink-100 transition-colors whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
            <button type="button" onClick={() => onStartAuth('login')} className="hover:text-ink-100 transition-colors min-h-[44px]">
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onStartAuth('signup')}
              className="text-accent-sec-400 hover:underline font-semibold min-h-[44px]"
            >
              Get Started
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SpecCell({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="px-4 py-4 sm:px-6 sm:py-5 space-y-1">
      <span className="eyebrow-label block">{label}</span>
      <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">{value}</strong>
      <p className="text-xs text-ink-400">{detail}</p>
    </div>
  );
}
