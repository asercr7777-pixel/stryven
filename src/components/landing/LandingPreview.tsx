import { useState } from 'react';
import {
  Award,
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
  TrendingUp,
  Trophy,
  UserRound,
} from 'lucide-react';
import { RANKS } from '../../data/ranks';
import { CORE_TASKS, WORKOUT_SPLIT } from '../../data/tasks';
import { RankBadge } from '../ui/RankBadge';
import { XpBar } from '../ui/XpBar';
import { ProgressBar } from '../ui/ProgressBar';

type PreviewTabId =
  | 'dashboard'
  | 'quests'
  | 'training'
  | 'evolution'
  | 'profile'
  | 'challenges'
  | 'settings'
  | 'leaderboard';

const PREVIEW_TABS: { id: PreviewTabId; label: string; scope: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', scope: 'Command Deck', icon: LayoutDashboard },
  { id: 'quests', label: 'Quests', scope: 'Daily Ledger', icon: Target },
  { id: 'training', label: 'Training', scope: '6-Day Split', icon: Dumbbell },
  { id: 'evolution', label: 'Evolution', scope: 'Analytics & Tree', icon: TrendingUp },
  { id: 'challenges', label: 'Challenges', scope: 'Trials & Bosses', icon: Trophy },
  { id: 'leaderboard', label: 'Leaderboard', scope: 'Standings', icon: Medal },
  { id: 'profile', label: 'Hunter Profile', scope: 'Gear & Honors', icon: UserRound },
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
    <div className="border border-white/[0.12] rounded-md bg-ink-950/90 overflow-hidden">
      {/* Workstation Chrome Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] bg-elevated1/90 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          </div>
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-ink-200">
            STRYVEN // {currentMeta.label}
          </span>
        </div>
        <span className="font-mono text-xs text-ink-400">
          8 Modules · Interactive Live Preview
        </span>
      </div>

      {/* Multi-Pane Desktop Workstation Frame (Left Rail + Main Stage) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Module Index Rail (Horizontal scroll strip on mobile, dedicated vertical rail on desktop) */}
        <aside
          aria-label="Workstation modules"
          className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-white/[0.1] bg-elevated1/45"
        >
          <div className="hidden lg:block px-4 py-3 border-b border-white/[0.08]">
            <span className="eyebrow-label text-ink-400">Workspace Modules</span>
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
                      ? 'bg-accent-500/[0.09] text-ink-100'
                      : 'text-ink-400 hover:bg-white/[0.03] hover:text-ink-200'
                  }`}
                >
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="hidden lg:block absolute left-0 top-2 bottom-2 w-[2px] bg-accent-400"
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

        {/* Open Architectural Canvas (Zero stacked box walls) */}
        <div className="lg:col-span-9 p-5 sm:p-7 min-h-[360px] flex flex-col justify-between gap-6">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                <div className="space-y-1">
                  <span className="eyebrow-label text-accent-400">Command Deck · Live Rank &amp; Execution</span>
                  <h4 className="font-display text-xl font-bold text-ink-100">
                    Deterministic XP, Active Streak &amp; Daily Commitments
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

                <div className="lg:col-span-5 grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-md self-start">
                  <PreviewMetric label="Starter Tier" value={starterRank.name} />
                  <PreviewMetric label="Daily Guard" value="10,000 XP" />
                  <PreviewMetric label="Core Quests" value={`${CORE_TASKS.length} Active`} />
                  <PreviewMetric label="Streak Rule" value="1 Action / Day" />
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
                  <span className="eyebrow-label text-accent-sec-400">Extra Quests &amp; Filtering</span>
                  <p className="text-xs text-ink-300 leading-relaxed">
                    Pair core habits with custom Extra Quests for study sessions, deep work blocks, or mobility routines across All, Pending, and Completed views.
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
                Supports keyboard day navigation, custom day names, exercise editing, Focus Mode, rest alerts, and full calendar history logs (150 XP / qualifying day).
              </p>
            </div>
          )}

          {activeTab === 'evolution' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-6 space-y-4">
                <div>
                  <span className="eyebrow-label text-accent-400">Analytics &amp; Skill Tree</span>
                  <p className="mt-1.5 text-xs text-ink-300 leading-relaxed">
                    7, 14, and 30-day charts across XP Earned, Quests Completed, Sessions, and Minutes—plus an interactive 4-branch skill tree.
                  </p>
                </div>
                <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-md">
                  <PreviewMetric label="Strength" value="Session Count" />
                  <PreviewMetric label="Endurance" value="Logged Hours" />
                  <PreviewMetric label="Discipline" value="Quest Avg %" />
                  <PreviewMetric label="Consistency" value="Streak Days" />
                </div>
              </div>
              <div className="md:col-span-6 space-y-3 border-t md:border-t-0 md:border-l border-white/[0.08] pt-4 md:pt-0 md:pl-6">
                <span className="eyebrow-label text-accent-sec-400">28-Day Rolling Streak Grid</span>
                <p className="text-xs text-ink-400">
                  Visualizes active execution days and Full-Clear milestones next to all 20 rank thresholds.
                </p>
                <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
                  {Array.from({ length: 14 }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-8 rounded-md border text-xs font-mono flex items-center justify-center ${
                        idx % 3 === 0 || idx === 13
                          ? 'border-accent-400/50 bg-accent-500/15 text-ink-100'
                          : 'border-white/10 bg-elevated1/60 text-ink-500'
                      }`}
                    >
                      {idx + 1}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'challenges' && (
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] border-y border-white/[0.08]">
              <div className="py-4 md:pr-5 space-y-2.5">
                <span className="eyebrow-label text-accent-sec-400">Daily Challenges</span>
                <p className="text-sm font-semibold text-ink-100">24-Hour Objectives</p>
                <p className="text-xs text-ink-400">Evaluated directly on today&apos;s quests and logged workouts (60–150 XP).</p>
                <ProgressBar value={2} max={3} compact />
              </div>
              <div className="py-4 md:px-5 space-y-2.5">
                <span className="eyebrow-label text-accent-400">Weekly Missions</span>
                <p className="text-sm font-semibold text-ink-100">7-Day Consistency</p>
                <p className="text-xs text-ink-400">Tracks 3 training sessions, 20 quests, or a 5-day active week.</p>
                <ProgressBar value={3} max={5} compact tone="emerald" />
              </div>
              <div className="py-4 md:pl-5 space-y-2.5">
                <span className="eyebrow-label text-gold-400">Boss Trials</span>
                <p className="text-sm font-semibold text-ink-100">Multi-Stage Unlocks</p>
                <p className="text-xs text-ink-400">Verified XP, workout count, full-clear days, and streak unlocks.</p>
                <ProgressBar value={1} max={1} compact tone="gold" />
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
                  <span className="eyebrow-label text-gold-400">Hunter Identity &amp; Armory</span>
                  <h4 className="font-display text-lg font-bold text-ink-100">Custom Portrait, Banner &amp; Gear Loadout</h4>
                  <p className="text-xs text-ink-400">
                    Claim rank rewards at threshold milestones and equip Titles, Avatar Frames, Auras, Weapons, and Shields.
                  </p>
                </div>
              </div>
              <p className="text-xs text-ink-300 leading-relaxed">
                Includes inline name/banner calibration, verified Current &amp; Longest Streak metrics, discipline rates, and permanent honor badge archives.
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
                      className="border border-white/10 rounded-md px-2.5 py-2 flex items-center gap-2 text-xs text-ink-200"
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
            <span>All 8 modules included in every STRYVEN account</span>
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
