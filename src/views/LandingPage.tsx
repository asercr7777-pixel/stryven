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
  { href: '#top', label: 'Home' },
  { href: '#about', label: 'About' },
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
      {/* 3-Zone Public Top Bar */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/[0.09] bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#top');
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-ink-100 hover:opacity-90 transition"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent-400/40 bg-accent-500/15 text-accent-400">
              <Shield size={18} />
            </span>
            <span className="font-display text-lg font-bold tracking-[0.16em]">STRYVEN</span>
          </a>

          <nav aria-label="Public page navigation" className="hidden lg:flex items-center gap-6">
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
              className="hidden sm:inline-flex items-center min-h-[40px] px-2 text-sm font-medium text-ink-300 hover:text-ink-100 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onStartAuth('signup')}
              className="btn-primary !min-h-[40px] !py-2 px-4 text-xs uppercase tracking-wider whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-ink-200 hover:bg-white/5"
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
              className="flex items-center min-h-[44px] rounded-xl px-3 text-sm font-medium text-ink-200 hover:bg-white/5 hover:text-ink-100"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="grid grid-cols-2 gap-2.5 pt-3 sv-divider">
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
            Get Started
          </button>
        </div>
      </Drawer>

      <main className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16 space-y-20 sm:space-y-24">
        {/* CHAPTER 1: HERO */}
        <section aria-labelledby="hero-heading" className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <p className="eyebrow-label text-accent-sec-400">STRYVEN · Personal Operating System</p>
                <h1
                  id="hero-heading"
                  className="font-display font-bold tracking-tight text-ink-100 leading-[1.05] text-balance"
                  style={{ fontSize: 'clamp(2.25rem, 4.1vw, 3.65rem)' }}
                >
                  BECOME THE VERSION YOU WERE MEANT TO BE.
                </h1>
                <p className="font-display text-lg sm:text-xl font-semibold text-accent-400 text-balance">
                  Your discipline. Your progression. Your evolution.
                </p>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-ink-300 max-w-xl">
                STRYVEN turns daily responsibilities, six-day physical training, streaks, and verified challenges into measurable XP and Hunter Rank progression—engineered for disciplined action, not empty noise.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onStartAuth('signup')}
                  className="btn-primary px-6 text-xs sm:text-sm uppercase tracking-wider font-bold whitespace-nowrap shrink-0"
                >
                  <span>START YOUR JOURNEY</span>
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('#preview')}
                  className="btn-ghost px-5 text-xs sm:text-sm uppercase tracking-wider font-semibold whitespace-nowrap shrink-0"
                >
                  <span>EXPLORE THE CONSOLE</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="sv-panel relative w-full overflow-hidden p-2.5 flex flex-col justify-between">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-ink-900">
                  {!heroImgFailed ? (
                    <img
                      src={heroHunterImg}
                      alt="Lone disciplined athlete standing inside STRYVEN dark obsidian training chamber"
                      width={1200}
                      height={670}
                      decoding="async"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-ink-900 via-ink-950 to-accent-600/20 p-6 text-center">
                      <Shield size={42} className="text-accent-400" />
                      <span className="font-display text-lg font-bold tracking-widest text-ink-100">STRYVEN</span>
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-ink-950 via-ink-950/75 to-transparent"
                  />
                  <div className="absolute inset-x-4 bottom-3.5 sm:inset-x-5 sm:bottom-4 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <span className="eyebrow-label text-accent-sec-400">Hunter Progression Architecture</span>
                      <p className="mt-0.5 font-display text-sm sm:text-base font-bold text-ink-100 leading-snug">
                        Built around verified daily execution
                      </p>
                    </div>
                    <RankBadge rank={RANKS[0]} size="sm" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <ArchitectureMetric label="Progression Ladder" value={`${RANKS.length} Ranks`} detail="E-Rank to System Overlord" />
            <ArchitectureMetric label="Core Ecosystem" value="8 Modules" detail="Unified command workspace" />
            <ArchitectureMetric label="Physical Split" value="6-Day Plan" detail="Timers, sets, reps & logs" />
            <ArchitectureMetric label="Daily Guardrail" value="10,000 XP" detail="Daily earned XP ceiling" />
          </div>
        </section>

        {/* CHAPTER 2: PLATFORM PURPOSE + REPEATABLE WORKFLOW */}
        <section id="about" aria-labelledby="about-heading" className="scroll-mt-24 space-y-8">
          <div className="sv-panel p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-ink-950">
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
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-2.5">
                <p className="eyebrow-label text-accent-400">Platform Purpose</p>
                <h2 id="about-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
                  MORE THAN A TRACKER. A SYSTEM FOR EVOLUTION.
                </h2>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-ink-300">
                STRYVEN replaces fleeting motivation with an operational rhythm: confirm daily commitments, execute structured workouts, review authentic analytics, and preserve your consistency across calendar history.
              </p>

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {[
                  'Build discipline through daily quests',
                  'Develop strength via a 6-day split',
                  'Protect streaks with calendar logic',
                  'Inspect real 7 / 14 / 30-day metrics',
                  'Climb 20 deterministic Hunter Ranks',
                  'Compete cleanly on verified standings',
                ].map((goal) => (
                  <li key={goal} className="sv-well px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-sm text-ink-200">
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                    <span>{goal}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {WORKFLOW_STEPS.map((item) => (
              <article key={item.step} className="sv-panel p-5 sm:p-6 space-y-2.5">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-400 block">
                  {item.step}
                </span>
                <h3 className="font-display text-xl font-bold text-ink-100">{item.title}</h3>
                <p className="text-sm text-ink-300 leading-relaxed">{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* CHAPTER 3: INTERACTIVE PRODUCT CONSOLE (8/8 MODULES) */}
        <section id="preview" aria-labelledby="preview-heading" className="scroll-mt-24 space-y-5">
          <div className="max-w-2xl space-y-2">
            <p className="eyebrow-label text-accent-sec-400">Product Showcase</p>
            <h2 id="preview-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
              Inspect every workspace before signing in.
            </h2>
          </div>
          <LandingPreview />
        </section>

        {/* CHAPTER 4: ALL 8 INTEGRATED MODULES + PILLARS */}
        <section id="ecosystem" aria-labelledby="ecosystem-heading" className="scroll-mt-24 space-y-6">
          <div className="max-w-3xl space-y-2">
            <p className="eyebrow-label text-accent-sec-400">Complete Ecosystem · Eight Integrated Modules</p>
            <h2 id="ecosystem-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
              Everything inside your Hunter workspace.
            </h2>
            <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
              Every module fulfills one distinct job—without duplicate dashboards or inflated vanity counters.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
            {ECOSYSTEM_MODULES.map((mod, idx) => {
              const spanClass =
                idx === 0 || idx === 3 || idx === 4 || idx === 7 ? 'lg:col-span-7' : 'lg:col-span-5';
              return (
                <article
                  key={mod.id}
                  className={`sv-panel p-5 sm:p-6 flex flex-col justify-between gap-4 ${spanClass}`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-accent-400 uppercase tracking-wider">
                        {mod.number} · {mod.title}
                      </span>
                      <span className="font-mono text-xs text-ink-400">Module</span>
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-ink-100">{mod.headline}</h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-ink-300">{mod.description}</p>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-3 sv-divider">
                    {mod.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-2 text-xs text-ink-300">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-sec-400" aria-hidden="true" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>

          <div className="sv-panel p-6 sm:p-8 space-y-5">
            <div className="max-w-2xl space-y-1.5">
              <p className="eyebrow-label text-accent-400">Why STRYVEN</p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-ink-100">
                Six core guarantees across your progression
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {VALUE_PILLARS.map((pillar) => (
                <div key={pillar.title} className="sv-well p-4 space-y-1.5">
                  <h4 className="font-display text-base font-bold text-ink-100">{pillar.title}</h4>
                  <p className="text-xs sm:text-sm text-ink-400 leading-relaxed">{pillar.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 5: PROGRESSION RULES, STREAKS, 20 RANKS & ATTRIBUTES */}
        <section id="progression" aria-labelledby="progression-heading" className="scroll-mt-24 space-y-8">
          <div className="max-w-3xl space-y-2">
            <p className="eyebrow-label text-accent-400">The Progression System</p>
            <h2 id="progression-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
              EVERY ACTION COUNTS. EVERY STEP MOVES YOU FORWARD.
            </h2>
            <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
              Progression follows transparent, deterministic formulas across XP caps, twenty Hunter Ranks, recorded attributes, and calendar-verified streaks.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <article className="lg:col-span-7 sv-panel p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="eyebrow-label text-accent-400">XP System</span>
                  <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Verified Reward Rules</h3>
                </div>
                <Zap size={20} className="text-accent-400 shrink-0" />
              </div>
              <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
                Earn XP once per completed quest or qualifying daily workout session, protected by server-verified caps.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {XP_RULES.map((item) => (
                  <div key={item.source} className="sv-well p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-xs font-semibold text-ink-100">{item.source}</strong>
                      <span className="font-mono text-xs font-bold text-accent-400 tabular-nums shrink-0">{item.reward}</span>
                    </div>
                    <p className="text-xs text-ink-400 leading-relaxed">{item.rule}</p>
                  </div>
                ))}
              </div>
            </article>

            <article className="lg:col-span-5 sv-panel p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="eyebrow-label text-accent-sec-400">Streak System</span>
                    <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Daily Continuity Rules</h3>
                  </div>
                  <Flame size={20} className="text-accent-400 shrink-0" />
                </div>
                <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
                  Build consistency by completing at least one qualifying activity each day. Opening the app alone never advances your streak.
                </p>

                <dl className="space-y-2.5 pt-1 text-xs">
                  <div className="sv-well px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Current Streak</dt>
                    <dd className="text-ink-400 text-right">Consecutive calendar days with 1+ action</dd>
                  </div>
                  <div className="sv-well px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Longest Streak</dt>
                    <dd className="text-ink-400 text-right">All-time peak across history</dd>
                  </div>
                  <div className="sv-well px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Streak Shields &amp; Calendar</dt>
                    <dd className="text-ink-400 text-right">1-day gap guard + 28-day heatmap</dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center gap-2 text-xs text-ink-400 pt-3 sv-divider">
                <CalendarDays size={15} className="text-accent-sec-400 shrink-0" />
                <span>Duplicate completions on the same day never double-increment your streak.</span>
              </div>
            </article>
          </div>

          <RankExplorer />

          <article className="sv-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="eyebrow-label text-accent-sec-400">Attributes</span>
                <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Measured Performance Indicators</h3>
                <p className="text-xs sm:text-sm text-ink-400 mt-0.5">
                  Attributes update from real workout logs, quest history, and streak consistency.
                </p>
              </div>
              <TrendingUp size={20} className="text-accent-sec-400 shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {TRACKED_ATTRIBUTES.map((attr) => (
                <div key={attr.name} className="sv-well p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-display text-sm font-bold text-ink-100">{attr.name}</strong>
                    <span className="font-mono text-xs text-accent-400">{attr.status}</span>
                  </div>
                  <p className="text-xs text-ink-400 leading-relaxed">{attr.source}</p>
                </div>
              ))}
            </div>
          </article>
        </section>

        {/* CHAPTER 6: FAQ (ALL 13) + FINAL CTA */}
        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-24 space-y-6">
          <div className="max-w-2xl space-y-2">
            <p className="eyebrow-label text-accent-400">Frequently Asked Questions</p>
            <h2 id="faq-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 text-balance">
              Clear answers about how STRYVEN operates.
            </h2>
          </div>

          <div className="sv-panel divide-y divide-white/[0.08]">
            {LANDING_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.question} className="px-5 sm:px-6">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-4 sm:py-5 text-left"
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
        </section>

        <section aria-labelledby="final-cta-heading" className="sv-panel p-7 sm:p-10 lg:p-12 text-center space-y-5">
          <p className="eyebrow-label text-accent-sec-400">Begin Today</p>
          <h2 id="final-cta-heading" className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-ink-100 text-balance">
            YOUR NEXT EVOLUTION STARTS HERE.
          </h2>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-ink-300 leading-relaxed">
            Build discipline, execute structured training, and watch real progression compound day by day.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onStartAuth('signup')}
              className="btn-primary px-6 text-xs sm:text-sm uppercase tracking-wider font-bold whitespace-nowrap shrink-0"
            >
              <span>CREATE YOUR ACCOUNT</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => onStartAuth('login')}
              className="btn-ghost px-6 text-xs sm:text-sm uppercase tracking-wider font-semibold whitespace-nowrap shrink-0"
            >
              <span>SIGN IN</span>
            </button>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.09] bg-canvas/90">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-400">
          <div className="flex items-center gap-2.5">
            <Dumbbell size={15} className="text-accent-400 shrink-0" aria-hidden="true" />
            <span className="font-display font-bold tracking-[0.14em] text-ink-200">STRYVEN</span>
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
            <button type="button" onClick={() => onStartAuth('login')} className="hover:text-ink-100 transition-colors">
              Sign In
            </button>
            <button type="button" onClick={() => onStartAuth('signup')} className="text-accent-400 hover:underline font-semibold">
              Get Started
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ArchitectureMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="sv-panel p-4 sm:p-5 space-y-1">
      <span className="eyebrow-label block">{label}</span>
      <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">{value}</strong>
      <p className="text-xs text-ink-400">{detail}</p>
    </div>
  );
}
