import { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock3,
  Dumbbell,
  Flame,
  LayoutDashboard,
  Medal,
  Settings,
  Shield,
  Sliders,
  Target,
  UserRound,
} from 'lucide-react';
import { RANKS } from '../../data/ranks';
import { CORE_TASKS, WORKOUT_SPLIT } from '../../data/tasks';
import { RankBadge } from '../ui/RankBadge';
import { XpBar } from '../ui/XpBar';

type PreviewTabId =
  | 'dashboard'
  | 'quests'
  | 'training'
  | 'study'
  | 'leaderboard'
  | 'profile'
  | 'settings';

const PREVIEW_TABS: { id: PreviewTabId; label: string; scope: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', scope: 'Command Deck', icon: LayoutDashboard },
  { id: 'quests', label: 'Quests', scope: 'Daily Ledger', icon: Target },
  { id: 'training', label: 'Training', scope: '6-Day Split', icon: Dumbbell },
  { id: 'study', label: 'Study', scope: 'Focus & Subjects', icon: BookOpen },
  { id: 'leaderboard', label: 'Leaderboard', scope: 'Global Standings', icon: Medal },
  { id: 'profile', label: 'Hunter Profile', scope: 'Armory & 20 Ranks', icon: UserRound },
  { id: 'settings', label: 'Settings', scope: '7 Categories', icon: Settings },
];

export function LandingPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('dashboard');
  const [sampleDone, setSampleDone] = useState<Record<string, boolean>>({ [CORE_TASKS[0]?.id ?? 'sleep']: true });
  const starterRank = RANKS[0];
  const sampleRank = RANKS[3];
  const currentMeta = PREVIEW_TABS.find((t) => t.id === activeTab) ?? PREVIEW_TABS[0];

  const toggleSampleQuest = (id: string) => {
    setSampleDone((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="sv-monolith overflow-hidden">
      <div className="h-[2px] w-full bg-gradient-to-r from-accent-500 via-accent-sec-400 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] bg-elevated1/90 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-sm bg-accent-400/70" />
            <span className="h-2.5 w-2.5 rounded-sm bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-sm bg-white/20" />
          </div>
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-ink-200">
            STRYVEN // {currentMeta.label}
          </span>
        </div>
        <span className="font-mono text-xs text-ink-400">
          7 Core Modules · Interactive Architecture Preview
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <aside
          aria-label="Workstation modules"
          className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-white/[0.1] bg-elevated1/50"
        >
          <div className="hidden lg:block px-4 py-3 border-b border-white/[0.08]">
            <span className="eyebrow-label text-ink-400">Workspace Index</span>
          </div>
          <div
            role="tablist"
            aria-label="Application module previews"
            className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible divide-x lg:divide-x-0 lg:divide-y divide-white/[0.06]"
          >
            {PREVIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center gap-3 px-4 py-3.5 text-left min-h-[48px] whitespace-nowrap lg:whitespace-normal shrink-0 transition-colors ${
                    selected
                      ? 'bg-accent-500/[0.11] text-ink-100'
                      : 'text-ink-400 hover:bg-white/[0.03] hover:text-ink-200'
                  }`}
                >
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="hidden lg:block absolute left-0 top-2 bottom-2 w-[2.5px] bg-accent-400"
                    />
                  )}
                  <Icon size={16} className={selected ? 'text-accent-400 shrink-0' : 'text-ink-500 shrink-0'} />
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold leading-tight">{tab.label}</span>
                    <span className="hidden lg:block text-xs text-ink-500 truncate mt-0.5">{tab.scope}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-9 p-5 sm:p-7 min-h-[370px] flex flex-col justify-between gap-6">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                <div className="space-y-1">
                  <span className="eyebrow-label text-accent-400">Command Deck · Live Rank &amp; Execution</span>
                  <h4 className="font-display text-xl font-bold text-ink-100">
                    Deterministic XP, Active Streak &amp; Daily Execution
                  </h4>
                </div>
                <RankBadge rank={sampleRank} size="sm" />
              </div>

              <XpBar xp={sampleRank.xpRequired} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow-label text-accent-sec-400">Interactive Daily Quests</span>
                    <span className="font-mono text-xs text-ink-400">Click row to test</span>
                  </div>
                  <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                    {CORE_TASKS.slice(0, 3).map((t) => {
                      const done = Boolean(sampleDone[t.id]);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleSampleQuest(t.id)}
                          className="w-full flex items-center justify-between gap-3 py-3 text-xs text-left hover:bg-white/[0.025] px-1 transition-colors min-h-[44px]"
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            {done ? (
                              <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                            ) : (
                              <Circle size={16} className="text-ink-400 shrink-0" />
                            )}
                            <span className={`truncate font-medium ${done ? 'line-through text-ink-400' : 'text-ink-100'}`}>
                              {t.label}
                            </span>
                          </span>
                          <span className="font-mono text-accent-400 shrink-0 tabular-nums">+{t.points} XP</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-[4px] self-start">
                  <PreviewMetric label="Starter Tier" value={starterRank.name} />
                  <PreviewMetric label="Daily Guard" value="10,000 XP" />
                  <PreviewMetric label="Core Quests" value={`${CORE_TASKS.length} Active`} />
                  <PreviewMetric label="Study Budget" value="600 XP / day" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'quests' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-7 space-y-3">
                <span className="eyebrow-label text-accent-400">Main Quests · Core Commitments</span>
                <p className="text-xs text-ink-300 leading-relaxed">
                  Toggle, edit XP (0–200 XP cap), or add recurring Main Quests that reset every midnight.
                </p>
                <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                  {CORE_TASKS.slice(0, 4).map((t) => (
                    <div key={t.id} className="flex items-center justify-between py-3 text-xs">
                      <span className="text-ink-100 font-medium">{t.label}</span>
                      <span className="font-mono text-accent-400 tabular-nums">+{t.points} XP</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-white/[0.08] pt-4 md:pt-0 md:pl-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="eyebrow-label text-accent-sec-400">Category Structure &amp; Filtering</span>
                  <p className="text-xs text-ink-300 leading-relaxed">
                    Organize Main Quests across Physical, Mindset, Discipline, and Execution categories, reorder priorities, and filter across All, Pending, and Completed views.
                  </p>
                </div>
                <div className="border-t border-white/[0.08] pt-3 text-xs text-ink-400 space-y-1">
                  <p className="font-semibold text-ink-100">Single Daily Claim Guardrail</p>
                  <p>Each quest awards XP once per calendar day after confirmation and stays capped at 200 XP.</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'training' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <div>
                  <span className="eyebrow-label text-accent-sec-400">Training Chamber · 6-Day Split</span>
                  <h4 className="font-display text-lg font-bold text-ink-100 mt-0.5">
                    Structured Workouts, Live Clocks &amp; Rest Timers
                  </h4>
                </div>
                <div className="flex items-center gap-2 font-mono text-sm font-bold text-ink-100 tabular-nums">
                  <Clock3 size={16} className="text-accent-400" />
                  <span>00:45:00</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-y border-white/[0.08]">
                {WORKOUT_SPLIT.slice(0, 3).map((day) => (
                  <div key={day.id} className="py-3 sm:px-4 first:sm:pl-0 last:sm:pr-0 space-y-1">
                    <p className="text-xs font-bold text-ink-100">{day.name}</p>
                    <p className="text-xs text-ink-400">{day.description}</p>
                    <p className="text-xs font-mono text-accent-sec-400 pt-1">
                      {day.sections.map((s) => s.name).join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-ink-400">
                Supports Previous/Next/Direct day navigation across all 6 days, custom day names, exercise editing, Focus Mode, rest alerts, and full calendar history logs (150 XP / qualifying day).
              </p>
            </div>
          )}

          {activeTab === 'study' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-7 space-y-4">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <div>
                    <span className="eyebrow-label text-accent-400">Study Focus Deck</span>
                    <h4 className="font-display text-lg font-bold text-ink-100 mt-0.5">
                      Deep Work Timer, Subjects &amp; Analytics
                    </h4>
                  </div>
                  <span className="font-mono text-sm font-bold text-accent-sec-400 tabular-nums">01:15:00</span>
                </div>
                <p className="text-xs text-ink-300 leading-relaxed">
                  Create color-coded Subjects with weekly hour targets, run a refresh-resilient Focus Timer with session notes, and track 14-day focus distributions.
                </p>
                <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-[4px]">
                  <PreviewMetric label="Earn Rate" value="3 XP / min" />
                  <PreviewMetric label="Minimum Block" value="5 Minutes" />
                  <PreviewMetric label="Session Ceiling" value="180 XP Max" />
                  <PreviewMetric label="Daily Budget" value="600 XP / day" />
                </div>
              </div>
              <div className="md:col-span-5 space-y-3 border-t md:border-t-0 md:border-l border-white/[0.08] pt-4 md:pt-0 md:pl-6">
                <span className="eyebrow-label text-accent-sec-400">Subject Allocation Preview</span>
                <div className="space-y-3 pt-1">
                  {[
                    { name: 'Mathematics', pct: 82, mins: '195m / 240m', color: '#8b5cf6' },
                    { name: 'Systems Architecture', pct: 64, mins: '115m / 180m', color: '#06b6d4' },
                    { name: 'Languages & Reading', pct: 50, mins: '60m / 120m', color: '#10b981' },
                  ].map((subj) => (
                    <div key={subj.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink-100">{subj.name}</span>
                        <span className="font-mono text-ink-400 tabular-nums">{subj.mins}</span>
                      </div>
                      <div className="h-1.5 w-full bg-white/[0.07] rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${subj.pct}%`, backgroundColor: subj.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'leaderboard' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-7 space-y-2.5">
                <div className="flex items-center gap-2 text-gold-400">
                  <Award size={17} />
                  <span className="eyebrow-label text-gold-400">Live Multi-Mode Standings</span>
                </div>
                <h4 className="font-display text-lg font-bold text-ink-100">
                  Global All-Time · Weekly Rankings · Streak Leaders
                </h4>
                <p className="text-xs text-ink-300 leading-relaxed">
                  Displays strictly real participating STRYVEN accounts synced via Supabase. Zero simulated rivals. Toggle your leaderboard visibility off at any time.
                </p>
              </div>
              <ul className="md:col-span-5 space-y-2.5 border-t md:border-t-0 md:border-l border-white/[0.08] pt-4 md:pt-0 md:pl-6 text-xs text-ink-300">
                <li className="flex items-center gap-2">
                  <Flame size={14} className="text-accent-400 shrink-0" />
                  <span>Weekly tables reset cleanly by ISO week</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Canonical Hunter Rank computed from XP</span>
                </li>
                <li className="flex items-center gap-2">
                  <Shield size={14} className="text-accent-sec-400 shrink-0" />
                  <span>Instant privacy row removal on toggle</span>
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-white/[0.08]">
                <RankBadge rank={sampleRank} size="md" />
                <div className="space-y-1">
                  <span className="eyebrow-label text-gold-400">Hunter Dossier &amp; Rank Roadmap</span>
                  <h4 className="font-display text-lg font-bold text-ink-100">All 20 Ranks, Gear Vault &amp; Study Stats</h4>
                  <p className="text-xs text-ink-400">
                    Claim Weapons, Shields, Auras, and Titles at threshold milestones—individually or via Claim All.
                  </p>
                </div>
              </div>
              <p className="text-xs text-ink-300 leading-relaxed">
                Combines portrait customization, equipped loadout, Study Progress hours &amp; streaks, verified Training totals, and the permanent Honor Badge archive.
              </p>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-accent-400" />
                  <span className="eyebrow-label text-accent-400">7-Category Command Preferences</span>
                </div>
                <p className="text-xs text-ink-300 leading-relaxed">
                  Structured workspace covering Appearance, Personalization, Preferences, Notifications, Privacy, Accessibility, and Data &amp; Account.
                </p>
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {[
                    { name: 'Void', hex: '#8b5cf6' },
                    { name: 'Nexus', hex: '#06b6d4' },
                    { name: 'Forge', hex: '#f97316' },
                    { name: 'Titan', hex: '#eab308' },
                  ].map((t) => (
                    <div
                      key={t.name}
                      className="border border-white/10 rounded-[4px] px-2.5 py-2 flex items-center gap-2 text-xs text-ink-200"
                    >
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: t.hex }} />
                      <span className="truncate">{t.name}</span>
                    </div>
                  ))}
                </div>
              </div>
              <ul className="md:col-span-5 space-y-2 border-t md:border-t-0 md:border-l border-white/[0.08] pt-4 md:pt-0 md:pl-6 text-xs text-ink-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Reduced Motion &amp; High Contrast switches</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Instant Leaderboard visibility control</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Cloud sync, PWA install &amp; cache tools</span>
                </li>
              </ul>
            </div>
          )}

          <div className="border-t border-white/[0.08] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
            <span className="font-mono uppercase tracking-wider">Module Scope: {currentMeta.scope}</span>
            <span>All 7 modules included in every STRYVEN account</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3.5 space-y-1">
      <span className="eyebrow-label block">{label}</span>
      <strong className="block text-xs font-semibold text-ink-100 tabular-nums truncate">{value}</strong>
    </div>
  );
}
