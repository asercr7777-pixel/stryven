import { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock3,
  Compass,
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
  | 'rules'
  | 'training'
  | 'study'
  | 'leaderboard'
  | 'profile'
  | 'settings';

const PREVIEW_TABS: { id: PreviewTabId; label: string; scope: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', scope: 'Command Center', icon: LayoutDashboard },
  { id: 'quests', label: 'Quests', scope: 'Daily Commitments', icon: Target },
  { id: 'rules', label: 'THE RULES', scope: 'Personal Code', icon: Compass },
  { id: 'training', label: 'Training', scope: '6-Day Split', icon: Dumbbell },
  { id: 'study', label: 'Study', scope: 'Focus & Revisions', icon: BookOpen },
  { id: 'leaderboard', label: 'Leaderboard', scope: 'Live Standings', icon: Medal },
  { id: 'profile', label: 'Profile', scope: '20 Ranks & Gear', icon: UserRound },
  { id: 'settings', label: 'Settings', scope: 'Atmosphere & Sync', icon: Settings },
];

export function AegisSystemPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('dashboard');
  const [sampleDone, setSampleDone] = useState<Record<string, boolean>>({
    [CORE_TASKS[0]?.id ?? 'sleep']: true,
  });
  const starterRank = RANKS[0];
  const sampleRank = RANKS[3];
  const currentMeta = PREVIEW_TABS.find((t) => t.id === activeTab) ?? PREVIEW_TABS[0];

  const toggleSampleQuest = (id: string) => {
    setSampleDone((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="sv-monolith overflow-hidden">
      {/* Top Horizontal Module Dock (Mirroring the STRYVEN Workspace Shell) */}
      <div className="border-b border-white/[0.1] bg-elevated2/65 px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Shield size={15} className="text-accent-400" />
            <span className="font-display text-sm font-bold tracking-[0.14em] text-ink-100">STRYVEN</span>
            <span className="text-ink-500" aria-hidden="true">·</span>
            <span className="text-xs text-ink-300">{currentMeta.scope}</span>
          </div>
          <span className="text-xs font-mono text-ink-400">Interactive Workspace Preview</span>
        </div>

        <div
          role="tablist"
          aria-label="Application module previews"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1.5"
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
                className={`relative inline-flex items-center gap-2 px-3 py-2 min-h-[42px] rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selected
                    ? 'bg-accent-500/18 text-ink-100'
                    : 'text-ink-400 hover:bg-white/[0.04] hover:text-ink-100'
                }`}
              >
                <Icon size={14} className={selected ? 'text-accent-400' : 'text-ink-400'} />
                <span>{tab.label}</span>
                {selected && (
                  <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-accent-sec-400 to-accent-400" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview Viewport Canvas */}
      <div className="p-6 sm:p-8 min-h-[340px] flex flex-col justify-between gap-6">
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div className="space-y-1">
                <span className="text-xs font-medium text-accent-400">Daily Command Overview</span>
                <h3 className="font-display text-xl font-bold text-ink-100">
                  Active Rank, Daily Execution &amp; Live Progress
                </h3>
              </div>
              <RankBadge rank={sampleRank} size="sm" />
            </div>

            <XpBar xp={sampleRank.xpRequired} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-1">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-200">Interactive Sample Quests</span>
                  <span className="font-mono text-ink-400">Click row to test</span>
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
                            <CheckCircle2 size={16} className="text-accent-sec-400 shrink-0" />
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

              <div className="lg:col-span-5 grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg self-start">
                <PreviewMetric label="Starter Tier" value={starterRank.name} />
                <PreviewMetric label="Daily Guard" value="10,000 XP" />
                <PreviewMetric label="Core Quests" value={`${CORE_TASKS.length} Active`} />
                <PreviewMetric label="Study Budget" value="600 XP / day" />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'quests' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-7 space-y-3">
              <h3 className="font-display text-lg font-bold text-ink-100">Main Quests Ledger</h3>
              <p className="text-xs text-ink-300 leading-relaxed">
                Customize unlimited recurring daily commitments, configure base XP up to 100 per quest, and confirm completion once per calendar day.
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
            <div className="md:col-span-5 border-t md:border-t-0 md:border-s border-white/[0.08] pt-5 md:pt-0 md:ps-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-ink-100">Category Filtering</h4>
                <p className="text-xs text-ink-300 leading-relaxed">
                  Group quests by Physical, Mindset, Discipline, or Execution categories, reorder priorities, and filter across All, Pending, or Completed.
                </p>
              </div>
              <div className="border-t border-white/[0.08] pt-3 text-xs text-ink-400 space-y-1">
                <p className="font-semibold text-ink-100">Calendar Reset Guardrail</p>
                <p>Completed quests lock until midnight so daily XP totals stay authentic across devices.</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'rules' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-7 space-y-3">
              <div className="flex items-center gap-2">
                <Compass size={16} className="text-accent-400" />
                <span className="text-xs font-semibold text-accent-400">Personal Code System</span>
              </div>
              <h3 className="font-display text-lg font-bold text-ink-100">Seven Self-Defined Elements</h3>
              <p className="text-xs text-ink-300 leading-relaxed">
                Name seven personal elements, write your own principles, and record +1 permanent point every time you genuinely live by your code.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {['Element 01', 'Element 02', 'Element 03', 'Element 04', 'Element 05', 'Element 06', 'Element 07'].map((slot) => (
                  <div
                    key={slot}
                    className="border border-white/[0.1] rounded-md bg-ink-950/60 px-2.5 py-2 text-xs font-mono text-ink-300"
                  >
                    {slot}
                  </div>
                ))}
              </div>
            </div>
            <div className="md:col-span-5 border-t md:border-t-0 md:border-s border-white/[0.08] pt-5 md:pt-0 md:ps-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-ink-100">Strictly Independent</h4>
                <p className="text-xs text-ink-300 leading-relaxed">
                  THE RULES is private to your account and never affects XP, Hunter Rank, daily caps, streaks, or the public leaderboard.
                </p>
              </div>
              <div className="border-t border-white/[0.08] pt-3 text-xs text-ink-400 space-y-1">
                <p className="font-semibold text-ink-100">Auditable Ledger</p>
                <p>Archiving a rule preserves every historical point earned. Accidental logs can be reversed cleanly.</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'training' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
              <div>
                <span className="text-xs font-medium text-accent-sec-400">6-Day Strength Split</span>
                <h3 className="font-display text-lg font-bold text-ink-100 mt-0.5">
                  Structured Workouts, Live Clocks &amp; Rest Timers
                </h3>
              </div>
              <div className="flex items-center gap-2 font-mono text-sm font-bold text-ink-100 tabular-nums">
                <Clock3 size={16} className="text-accent-400" />
                <span>00:45:00</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-y border-white/[0.08]">
              {WORKOUT_SPLIT.slice(0, 3).map((day) => (
                <div key={day.id} className="py-3.5 sm:px-4 first:sm:pl-0 last:sm:pr-0 space-y-1">
                  <p className="text-xs font-bold text-ink-100">{day.name}</p>
                  <p className="text-xs text-ink-400">{day.description}</p>
                  <p className="text-xs font-mono text-accent-sec-400 pt-1">
                    {day.sections.map((s) => s.name).join(' · ')}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-ink-400">
              Includes all 6 split days, custom day names, per-set rep logging, rest countdowns, Focus Mode, and permanent workout history (150 XP / qualifying day).
            </p>
          </div>
        )}

        {activeTab === 'study' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-7 space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div>
                  <span className="text-xs font-medium text-accent-400">Deep Work &amp; Spaced Revisions</span>
                  <h3 className="font-display text-lg font-bold text-ink-100 mt-0.5">
                    Pomodoro, Stopwatch, Tasks &amp; Revisions
                  </h3>
                </div>
                <span className="font-mono text-sm font-bold text-accent-sec-400 tabular-nums">25:00</span>
              </div>
              <p className="text-xs text-ink-300 leading-relaxed">
                Organize custom subjects with target dates, link focus sessions directly to study tasks, schedule spaced revisions (1d → 3d → 7d → 14d → 30d), and monitor 14-day study telemetry.
              </p>
              <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-lg">
                <PreviewMetric label="Earn Rate" value="3 XP / min" />
                <PreviewMetric label="Timer Modes" value="Pomodoro & Stopwatch" />
                <PreviewMetric label="Session Ceiling" value="180 XP Max" />
                <PreviewMetric label="Daily Budget" value="600 XP / day" />
              </div>
            </div>
            <div className="md:col-span-5 space-y-3 border-t md:border-t-0 md:border-s border-white/[0.08] pt-5 md:pt-0 md:ps-6">
              <span className="text-xs font-semibold text-ink-200 block">Weekly Subject Allocation</span>
              <div className="space-y-3 pt-1">
                {[
                  { name: 'Mathematics', pct: 82, mins: '195m / 240m', color: '#7545D9' },
                  { name: 'Systems Architecture', pct: 64, mins: '115m / 180m', color: '#3975E8' },
                  { name: 'Languages & Reading', pct: 50, mins: '60m / 120m', color: '#8C5CFF' },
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
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-7 space-y-2.5">
              <div className="flex items-center gap-2 text-accent-400">
                <Award size={17} />
                <span className="text-xs font-semibold">Live Multi-Mode Standings</span>
              </div>
              <h3 className="font-display text-lg font-bold text-ink-100">
                All-Time XP · Weekly Momentum · Streak Leaders
              </h3>
              <p className="text-xs text-ink-300 leading-relaxed">
                Displays strictly real participating STRYVEN accounts synced via Supabase with zero simulated competitors.
              </p>
            </div>
            <ul className="md:col-span-5 space-y-2.5 border-t md:border-t-0 md:border-s border-white/[0.08] pt-5 md:pt-0 md:ps-6 text-xs text-ink-300">
              <li className="flex items-center gap-2">
                <Flame size={14} className="text-accent-400 shrink-0" />
                <span>Weekly standings reset cleanly by ISO week</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-accent-sec-400 shrink-0" />
                <span>Canonical Hunter Rank computed from XP</span>
              </li>
              <li className="flex items-center gap-2">
                <Shield size={14} className="text-accent-sec-400 shrink-0" />
                <span>One-click privacy toggle</span>
              </li>
            </ul>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-white/[0.08]">
              <RankBadge rank={sampleRank} size="md" />
              <div className="space-y-1">
                <span className="text-xs font-medium text-accent-400">Hunter Identity &amp; 20-Rank Roadmap</span>
                <h3 className="font-display text-lg font-bold text-ink-100">Weapons, Shields, Auras &amp; Titles</h3>
                <p className="text-xs text-ink-400">
                  Claim rank rewards at every milestone from E-Rank through System Overlord and equip them to your profile.
                </p>
              </div>
            </div>
            <p className="text-xs text-ink-300 leading-relaxed">
              Unifies portrait customization, equipped loadout, live Study focus hours, Training session totals, and permanent daily record history.
            </p>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-7 space-y-3">
              <div className="flex items-center gap-2">
                <Sliders size={16} className="text-accent-400" />
                <span className="text-xs font-semibold text-ink-100">7-Category System Calibration</span>
              </div>
              <p className="text-xs text-ink-300 leading-relaxed">
                Configure Dark Hunter OS atmosphere, backdrop layers, identity codename, daily routine toggles, notifications, privacy, accessibility, and real-time sync diagnostics.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {[
                  { name: 'Obsidian Base', hex: '#05060B' },
                  { name: 'Deep Navy', hex: '#0D1222' },
                  { name: 'Electric Blue', hex: '#3975E8' },
                  { name: 'Royal Violet', hex: '#8C5CFF' },
                ].map((t) => (
                  <div
                    key={t.name}
                    className="border border-white/[0.1] rounded-lg px-2.5 py-2 flex items-center gap-2 text-xs text-ink-200"
                  >
                    <span className="h-2.5 w-2.5 rounded-full shrink-0 border border-white/25" style={{ backgroundColor: t.hex }} />
                    <span className="truncate">{t.name}</span>
                  </div>
                ))}
              </div>
            </div>
            <ul className="md:col-span-5 space-y-2 border-t md:border-t-0 md:border-s border-white/[0.08] pt-5 md:pt-0 md:ps-6 text-xs text-ink-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-accent-sec-400 shrink-0" />
                <span>Unified Dark Hunter OS palette</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-accent-sec-400 shrink-0" />
                <span>Live Sync Queue &amp; Retry telemetry</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-accent-sec-400 shrink-0" />
                <span>Reduced Motion &amp; High Contrast modes</span>
              </li>
            </ul>
          </div>
        )}

        <div className="border-t border-white/[0.08] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-400">
          <span className="font-medium text-ink-200">{currentMeta.label} Module</span>
          <span>Cross-device synced · Offline resilient</span>
        </div>
      </div>
    </div>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3.5 space-y-1">
      <span className="text-xs text-ink-400 block">{label}</span>
      <strong className="block text-xs font-semibold text-ink-100 tabular-nums truncate">{value}</strong>
    </div>
  );
}
