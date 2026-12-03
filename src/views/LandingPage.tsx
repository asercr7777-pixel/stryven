import { useEffect, useState } from 'react';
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
  X,
  Zap,
} from 'lucide-react';
import heroHunterImg from '../assets/images/stryven_hero_hunter_1794667267929.jpg';
import evolutionMonolithImg from '../assets/images/stryven_evolution_monolith_1794667267470.jpg';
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
import { LandingPreview } from '../components/LandingPreview';

interface LandingPageProps {
  onStartAuth: (mode: 'login' | 'signup') => void;
}

const NAV_LINKS = [
  { href: '#top', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#ecosystem', label: 'Features' },
  { href: '#progression', label: 'Progression System' },
  { href: '#faq', label: 'FAQ' },
];

const FEATURED_RANK_TIERS = [
  { id: 'foundation', label: 'Awakening Tiers (E – B)', start: 0, end: 5 },
  { id: 'elite', label: 'Elite Tiers (A – SS Shadow)', start: 5, end: 10 },
  { id: 'monarch', label: 'Apex Tiers (Shadow Hunter – Overlord)', start: 10, end: 20 },
] as const;

export function LandingPage({ onStartAuth }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [rankBand, setRankBand] = useState<(typeof FEATURED_RANK_TIERS)[number]['id']>('foundation');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [monolithImgFailed, setMonolithImgFailed] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const scrollToSection = (href: string) => {
    setMobileMenuOpen(false);
    const id = href.replace(/^#/, '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeTierDef = FEATURED_RANK_TIERS.find((t) => t.id === rankBand) ?? FEATURED_RANK_TIERS[0];
  const visibleRanks = RANKS.slice(activeTierDef.start, activeTierDef.end);

  return (
    <div id="top" className="relative z-10 min-h-[100dvh] bg-ink-950 text-ink-100">
      {/* Public Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/10 bg-ink-950/90 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single clean wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#top');
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-ink-100 hover:opacity-90 transition"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ember-500/40 bg-ember-500/15 text-ember-400">
              <Shield size={18} />
            </span>
            <span className="font-display text-lg font-bold tracking-[0.16em]">STRYVEN</span>
          </a>

          {/* Zone 2: Clean single-line section links */}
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

          {/* Zone 3: Sign In text action + single primary Get Started CTA + Mobile Toggle */}
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onStartAuth('login')}
              className="hidden sm:inline-flex items-center min-h-[40px] text-sm font-medium text-ink-300 hover:text-ink-100 transition-colors whitespace-nowrap shrink-0"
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
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-ink-200 hover:bg-white/5"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Landing navigation menu"
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-start pt-16"
        >
          <button
            type="button"
            aria-label="Dismiss menu overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />
          <div className="relative mx-4 mt-3 sv-surface p-4 space-y-2 animate-slide-up">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="eyebrow-label text-frost-400">Navigation</span>
              <button
                type="button"
                aria-label="Close mobile menu"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-300 hover:bg-white/5 hover:text-ink-100"
              >
                <X size={18} />
              </button>
            </div>
            <nav aria-label="Mobile sections" className="grid grid-cols-1 gap-1">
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
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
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
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16 space-y-20 sm:space-y-24">
        {/* 1. HERO SECTION */}
        <section aria-labelledby="hero-heading" className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <p className="eyebrow-label text-frost-400">STRYVEN · Personal Operating System</p>
                <h1
                  id="hero-heading"
                  className="font-display font-bold tracking-tight text-ink-100 leading-[1.06] text-balance"
                  style={{ fontSize: 'clamp(2.25rem, 4.1vw, 3.65rem)' }}
                >
                  BECOME THE VERSION YOU WERE MEANT TO BE.
                </h1>
                <p className="font-display text-lg sm:text-xl font-semibold text-ember-400 text-balance">
                  Your discipline. Your progression. Your evolution.
                </p>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-ink-300 max-w-xl">
                STRYVEN is a personal development system designed to help you build discipline, improve your physical performance, develop stronger habits, and track your growth through a structured progression experience.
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
                  onClick={() => scrollToSection('#ecosystem')}
                  className="btn-ghost px-5 text-xs sm:text-sm uppercase tracking-wider font-semibold whitespace-nowrap shrink-0"
                >
                  <span>EXPLORE THE SYSTEM</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="sv-surface relative w-full overflow-hidden p-2.5 flex flex-col justify-between">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-ink-900">
                  {!heroImgFailed ? (
                    <img
                      src={heroHunterImg}
                      alt="Lone disciplined athlete standing inside STRYVEN dark obsidian training chamber"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-ink-900 via-ink-950 to-ember-600/20 p-6 text-center">
                      <Shield size={42} className="text-ember-400" />
                      <span className="font-display text-lg font-bold tracking-widest text-ink-100">STRYVEN</span>
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-ink-950 via-ink-950/75 to-transparent"
                  />
                  <div className="absolute inset-x-3.5 bottom-3 sm:inset-x-5 sm:bottom-4 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <span className="eyebrow-label text-frost-400 text-[10px]">Hunter Progression Architecture</span>
                      <p className="mt-0.5 font-display text-sm sm:text-base font-bold text-ink-100 truncate">
                        Built around verified daily execution
                      </p>
                    </div>
                    <RankBadge rank={RANKS[0]} size="sm" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Factual Architecture Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <ArchitectureMetric label="Progression Ladder" value={`${RANKS.length} Ranks`} detail="E-Rank to System Overlord" />
            <ArchitectureMetric label="Core Ecosystem" value="8 Modules" detail="Unified command workspace" />
            <ArchitectureMetric label="Physical Split" value="6-Day Plan" detail="Timers, sets, reps & logs" />
            <ArchitectureMetric label="Daily Guardrail" value="10,000 XP" detail="Daily earned XP ceiling" />
          </div>
        </section>

        {/* 2. WHAT IS STRYVEN? */}
        <section id="about" aria-labelledby="about-heading" className="scroll-mt-24">
          <div className="sv-surface p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-ink-950">
                {!monolithImgFailed ? (
                  <img
                    src={evolutionMonolithImg}
                    alt="Sculpted obsidian progression prism and metallic training rings on slate stone"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setMonolithImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-ink-900">
                    <Target size={36} className="text-ember-400" />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-2.5">
                <p className="eyebrow-label text-ember-400">Platform Purpose</p>
                <h2 id="about-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
                  MORE THAN A TRACKER. A SYSTEM FOR EVOLUTION.
                </h2>
              </div>

              <p className="text-sm sm:text-base leading-relaxed text-ink-300">
                STRYVEN turns personal development into a structured progression journey. Instead of relying only on motivation, users follow daily responsibilities, track physical training, complete challenges, build consistency, and measure their improvement over time.
              </p>

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {[
                  'Build discipline through daily actions',
                  'Develop physical strength through structured training',
                  'Improve consistency through daily streaks',
                  'Track personal development through real statistics',
                  'Progress through an XP and rank system',
                  'Challenge yourself and compete globally',
                ].map((goal) => (
                  <li key={goal} className="glass-soft px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-sm text-ink-200">
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                    <span>{goal}</span>
                  </li>
                ))}
              </ul>

              <p className="text-xs leading-relaxed text-ink-400 pt-1">
                STRYVEN is engineered to reinforce real-world habits and training logs—every point of XP and every streak day reflects documented action inside the system, never empty clicks.
              </p>
            </div>
          </div>
        </section>

        {/* 3. EXPLORE THE COMPLETE STRYVEN ECOSYSTEM (ALL 8 PAGES) */}
        <section id="ecosystem" aria-labelledby="ecosystem-heading" className="scroll-mt-24 space-y-6">
          <div className="max-w-3xl space-y-2">
            <p className="eyebrow-label text-frost-400">Complete Ecosystem · Eight Integrated Pages</p>
            <h2 id="ecosystem-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
              Everything inside your Hunter workspace.
            </h2>
            <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
              Every module serves a clear operational role—from planning daily obligations to logging six-day training splits and inspecting long-term consistency.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
            {ECOSYSTEM_MODULES.map((mod, idx) => {
              const spanClass =
                idx === 0 || idx === 3 || idx === 4 || idx === 7
                  ? 'lg:col-span-7'
                  : 'lg:col-span-5';
              return (
                <article
                  key={mod.id}
                  className={`sv-surface p-5 sm:p-6 flex flex-col justify-between gap-4 ${spanClass}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-ember-400">
                        {mod.number}. {mod.title}
                      </span>
                      <span className="font-mono text-[11px] text-ink-400">{mod.headline}</span>
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-ink-100">
                      {mod.headline}
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-ink-300">
                      {mod.description}
                    </p>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-3 border-t border-white/10">
                    {mod.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-2 text-xs text-ink-300">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-frost-400" aria-hidden="true" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>

        {/* 4. THE PROGRESSION SYSTEM */}
        <section id="progression" aria-labelledby="progression-heading" className="scroll-mt-24 space-y-8">
          <div className="max-w-3xl space-y-2">
            <p className="eyebrow-label text-ember-400">The Progression System</p>
            <h2 id="progression-heading" className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-100 text-balance">
              EVERY ACTION COUNTS. EVERY STEP MOVES YOU FORWARD.
            </h2>
            <p className="text-sm sm:text-base text-ink-300 leading-relaxed">
              Progression inside STRYVEN follows transparent, deterministic formulas across XP rewards, twenty Hunter Ranks, recorded attributes, and calendar-verified streaks.
            </p>
          </div>

          {/* XP Rules + Streak System */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <article className="lg:col-span-7 sv-surface p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="eyebrow-label text-ember-400">XP System</span>
                  <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Verified Reward Rules</h3>
                </div>
                <Zap size={20} className="text-ember-400 shrink-0" />
              </div>
              <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
                Earn XP through qualifying activities and completed responsibilities. Your XP represents your recorded progression inside STRYVEN.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {XP_RULES.map((item) => (
                  <div key={item.source} className="glass-soft p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-xs font-semibold text-ink-100">{item.source}</strong>
                      <span className="font-mono text-[11px] font-bold text-ember-400 tabular-nums shrink-0">{item.reward}</span>
                    </div>
                    <p className="text-xs text-ink-400 leading-relaxed">{item.rule}</p>
                  </div>
                ))}
              </div>
            </article>

            <article className="lg:col-span-5 sv-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="eyebrow-label text-frost-400">Streak System</span>
                    <h3 className="mt-1 font-display text-xl font-bold text-ink-100">Daily Continuity Rules</h3>
                  </div>
                  <Flame size={20} className="text-ember-400 shrink-0" />
                </div>
                <p className="text-xs sm:text-sm text-ink-300 leading-relaxed">
                  Build consistency by completing at least one qualifying activity each day. Simply opening the application does not count as an active day.
                </p>

                <dl className="space-y-2.5 pt-1 text-xs">
                  <div className="glass-soft px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Current Streak</dt>
                    <dd className="text-ink-400 text-right">Consecutive calendar days with 1+ qualifying action</dd>
                  </div>
                  <div className="glass-soft px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Longest Streak</dt>
                    <dd className="text-ink-400 text-right">All-time peak recorded across history</dd>
                  </div>
                  <div className="glass-soft px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <dt className="font-semibold text-ink-100">Streak Shields &amp; Calendar</dt>
                    <dd className="text-ink-400 text-right">1-day gap guard + 28-day activity heatmap</dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center gap-2 text-xs text-ink-400 pt-2 border-t border-white/10">
                <CalendarDays size={15} className="text-frost-400 shrink-0" />
                <span>Duplicate completions on the same day never double-increment your streak.</span>
              </div>
            </article>
          </div>

          {/* Real Hunter Ranks Explorer */}
          <article className="sv-surface p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="eyebrow-label text-gold-400">Hunter Ranks · 20 Progression Tiers</span>
                <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink-100">
                  Real Rank Names &amp; XP Thresholds
                </h3>
                <p className="text-xs sm:text-sm text-ink-300 mt-1 max-w-2xl">
                  Progress through the Hunter Rank system as you accumulate XP and meet the requirements for higher ranks.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-ink-950/90 p-1">
                {FEATURED_RANK_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setRankBand(tier.id)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                      rankBand === tier.id
                        ? 'bg-ember-500/20 text-ember-400 border border-ember-500/40'
                        : 'text-ink-400 hover:text-ink-100'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {visibleRanks.map((r) => (
                <div key={r.id} className="glass-soft p-3.5 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-bold" style={{ color: r.color }} aria-hidden="true">
                      {r.emoji}
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-ink-300">
                      {r.xpRequired.toLocaleString()} XP
                    </span>
                  </div>
                  <div>
                    <h4 className="font-display text-sm font-bold text-ink-100">{r.name}</h4>
                    <p className="mt-0.5 text-[11px] text-ink-400 leading-snug">{r.description}</p>
                  </div>
                  <p className="text-[10px] font-mono text-frost-400 truncate pt-1 border-t border-white/5">
                    Unlocks: {r.rewards.map((rw) => rw.label).join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </article>

          {/* Real Attributes */}
          <article className="sv-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="eyebrow-label text-frost-400">Attributes</span>
                <h3 className="mt-1 font-display text-xl font-bold text-ink-100">
                  Measured Performance Indicators
                </h3>
                <p className="text-xs sm:text-sm text-ink-400 mt-0.5">
                  Track the development attributes supported by STRYVEN and see how your progression evolves.
                </p>
              </div>
              <TrendingUp size={20} className="text-frost-400 shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {TRACKED_ATTRIBUTES.map((attr) => (
                <div key={attr.name} className="glass-soft p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-display text-sm font-bold text-ink-100">{attr.name}</strong>
                    <span className="font-mono text-[10px] text-ink-400">{attr.status}</span>
                  </div>
                  <p className="text-xs text-ink-400 leading-relaxed">{attr.source}</p>
                </div>
              ))}
            </div>
          </article>
        </section>

        {/* 5. HOW STRYVEN WORKS & WHY STRYVEN */}
        <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-24 space-y-12">
          <div className="space-y-6">
            <div className="max-w-2xl space-y-2">
              <p className="eyebrow-label text-ember-400">How STRYVEN Works</p>
              <h2 id="how-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 text-balance">
                Three repeatable steps from day one.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {WORKFLOW_STEPS.map((item) => (
                <article key={item.step} className="sv-surface p-5 sm:p-6 space-y-2.5">
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ember-400 block">
                    {item.step}
                  </span>
                  <h3 className="font-display text-xl font-bold text-ink-100">{item.title}</h3>
                  <p className="text-sm text-ink-300 leading-relaxed">{item.description}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="sv-surface p-6 sm:p-8 space-y-6">
            <div className="max-w-2xl space-y-2">
              <p className="eyebrow-label text-frost-400">Why STRYVEN?</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 text-balance">
                One unified personal development experience without guesswork.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {VALUE_PILLARS.map((pillar) => (
                <div key={pillar.title} className="glass-soft p-4 space-y-1.5">
                  <h3 className="font-display text-base font-bold text-ink-100">{pillar.title}</h3>
                  <p className="text-xs sm:text-sm text-ink-400 leading-relaxed">{pillar.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. VISUAL PREVIEW OF THE APPLICATION */}
        <section id="preview" aria-labelledby="preview-heading" className="scroll-mt-24 space-y-5">
          <div className="max-w-2xl space-y-2">
            <p className="eyebrow-label text-frost-400">Product Showcase</p>
            <h2 id="preview-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 text-balance">
              See what waits inside before you sign up.
            </h2>
          </div>
          <LandingPreview />
        </section>

        {/* 7. FAQ SECTION (ALL 13 QUESTIONS) */}
        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-24 space-y-6">
          <div className="max-w-2xl space-y-2">
            <p className="eyebrow-label text-ember-400">Frequently Asked Questions</p>
            <h2 id="faq-heading" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 text-balance">
              Clear answers about how STRYVEN operates.
            </h2>
          </div>

          <div className="sv-surface divide-y divide-white/10">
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
                      className={`shrink-0 text-ink-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-ember-400' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-6 text-xs sm:text-sm leading-relaxed text-ink-300">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. FINAL CALL TO ACTION */}
        <section aria-labelledby="final-cta-heading" className="sv-surface p-7 sm:p-10 lg:p-12 text-center space-y-5">
          <p className="eyebrow-label text-frost-400">Begin Today</p>
          <h2
            id="final-cta-heading"
            className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-ink-100 text-balance"
          >
            YOUR NEXT EVOLUTION STARTS HERE.
          </h2>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-ink-300 leading-relaxed">
            Stop waiting for the perfect moment. Build discipline, take action, and start tracking your progress.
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

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-ink-950/90">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-400">
          <div className="flex items-center gap-2.5">
            <Dumbbell size={15} className="text-ember-400 shrink-0" aria-hidden="true" />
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
            <button type="button" onClick={() => onStartAuth('signup')} className="text-ember-400 hover:underline font-semibold">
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
    <div className="sv-surface p-4 sm:p-5 space-y-1">
      <span className="eyebrow-label block">{label}</span>
      <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
        {value}
      </strong>
      <p className="text-xs text-ink-400">{detail}</p>
    </div>
  );
}
