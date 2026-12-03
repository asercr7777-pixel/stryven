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
  Shield,
  Target,
  TrendingUp,
  Trophy,
  UserRound,
} from 'lucide-react';
import { RANKS } from '../data/ranks';
import { CORE_TASKS, WORKOUT_SPLIT } from '../data/tasks';
import { RankBadge } from './ui/RankBadge';
import { XpBar } from './ui/XpBar';

type PreviewTabId = 'dashboard' | 'quests' | 'training' | 'evolution' | 'profile' | 'challenges' | 'leaderboard';

const PREVIEW_TABS: { id: PreviewTabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'quests', label: 'Quests', icon: Target },
  { id: 'training', label: 'Training', icon: Dumbbell },
  { id: 'evolution', label: 'Evolution', icon: TrendingUp },
  { id: 'profile', label: 'Hunter Profile', icon: UserRound },
  { id: 'challenges', label: 'Challenges', icon: Trophy },
  { id: 'leaderboard', label: 'Leaderboard', icon: Medal },
];

export function LandingPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('dashboard');
  const starterRank = RANKS[0];
  const sampleRank = RANKS[3]; // C-Rank (2,400 XP) — illustrative progression threshold from real RANKS

  return (
    <div className="sv-surface p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <span className="eyebrow-label text-frost-400">Illustrative Interface Preview</span>
          <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink-100">
            Inside the Obsidian Console
          </h3>
        </div>
        <p className="text-xs text-ink-400 max-w-md">
          Interactive preview built with STRYVEN&apos;s real rank thresholds, quests, and workout structure. No synthetic player rankings.
        </p>
      </div>

      {/* Tab Selector */}
      <div
        role="tablist"
        aria-label="Application module previews"
        className="flex flex-wrap gap-2"
      >
        {PREVIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 min-h-[42px] text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                active
                  ? 'btn-primary !min-h-[42px]'
                  : 'border border-white/10 bg-ink-950/70 text-ink-300 hover:text-ink-100 hover:border-white/20'
              }`}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Preview Surface */}
      <div className="rounded-2xl border border-white/10 bg-ink-950/90 p-4 sm:p-6">
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 glass-soft p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="eyebrow-label text-ember-400">Command Center Layout</span>
                  <h4 className="mt-1 font-display text-lg font-bold text-ink-100">
                    Rank, Daily XP Cap &amp; Quick Execution
                  </h4>
                </div>
                <RankBadge rank={sampleRank} size="sm" />
              </div>
              <XpBar xp={sampleRank.xpRequired} />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <PreviewStat label="Starter Rank" value={starterRank.name} />
                <PreviewStat label="Daily Cap" value="10,000 XP" />
                <PreviewStat label="Core Quests" value={`${CORE_TASKS.length} Defaults`} />
                <PreviewStat label="Streak Rule" value="Action / Day" />
              </div>
            </div>
            <div className="lg:col-span-5 glass-soft p-5 flex flex-col justify-between gap-3">
              <span className="eyebrow-label text-frost-400">Today&apos;s Mission Board</span>
              <div className="space-y-2">
                {CORE_TASKS.slice(0, 3).map((t, i) => (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      i === 0 ? 'border-emerald-500/30 bg-emerald-500/10 text-ink-300' : 'border-white/10 bg-ink-950/70 text-ink-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {i === 0 ? <CheckCircle2 size={15} className="text-emerald-400 shrink-0" /> : <Circle size={15} className="text-ink-400 shrink-0" />}
                      <span className="truncate">{t.label}</span>
                    </span>
                    <span className="font-mono text-ember-400 shrink-0 tabular-nums">+{t.points} XP</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'quests' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-soft p-5 space-y-3">
              <span className="eyebrow-label text-ember-400">Main Quests (Core Defaults)</span>
              <p className="text-xs text-ink-400">
                Toggle, reorder, edit XP (0–200 XP cap), or add new core commitments that reset daily at midnight.
              </p>
              <div className="space-y-2">
                {CORE_TASKS.slice(0, 4).map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2 text-xs">
                    <span className="text-ink-100 font-medium">{t.label}</span>
                    <span className="font-mono text-ember-400 tabular-nums">+{t.points} XP</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="glass-soft p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <span className="eyebrow-label text-frost-400">Extra Quests &amp; Filters</span>
                <p className="text-xs text-ink-400 leading-relaxed">
                  Add custom Extra Quests for project blocks, study hours, or personal habits. Filter instantaneously across All, Pending, and Completed views.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-ink-950/70 p-3.5 text-xs text-ink-300 space-y-1">
                <p className="font-semibold text-ink-100">Anti-Inflation Rule</p>
                <p>Each quest awards XP once per calendar day after confirmation and cannot exceed 200 XP per task.</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'training' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 glass-soft p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="eyebrow-label text-frost-400">6-Day Split Architecture</span>
                <span className="font-mono text-xs text-ink-400">150 XP / qualifying day</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {WORKOUT_SPLIT.map((day) => (
                  <div key={day.id} className="rounded-xl border border-white/10 bg-ink-950/70 p-3 space-y-1">
                    <p className="text-xs font-bold text-ink-100">{day.name}</p>
                    <p className="text-[11px] text-ink-400">{day.description}</p>
                    <p className="text-[10px] font-mono text-frost-400 pt-1">
                      {day.sections.map((s) => s.name).join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-ink-400">
                Days 1–6 support custom day names, exercise creation, set/rep edits, and per-user workout history logs.
              </p>
            </div>
            <div className="lg:col-span-5 glass-soft p-5 flex flex-col justify-between gap-3">
              <span className="eyebrow-label text-ember-400">Integrated Session Timers</span>
              <div className="rounded-xl border border-white/10 bg-ink-950/70 p-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-mono text-ink-400 block">Workout Clock</span>
                  <strong className="font-mono text-xl font-bold tabular-nums text-ink-100">00:45:00</strong>
                </div>
                <Clock3 size={20} className="text-ember-400" />
              </div>
              <p className="text-xs text-ink-400">
                Includes rest timer countdowns, completed-sets logging, and 30-second minimum verification for daily training XP.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'evolution' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-soft p-5 space-y-3">
              <span className="eyebrow-label text-ember-400">Analytics &amp; Skill Tree</span>
              <p className="text-xs text-ink-300 leading-relaxed">
                Explore 7, 14, and 30-day charts covering XP Earned, Quests Completed, Training Sessions, and Training Duration—paired with a daily note inspector.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <PreviewStat label="Strength" value="Session Count" />
                <PreviewStat label="Endurance" value="Logged Hours" />
                <PreviewStat label="Discipline" value="Quest Avg %" />
                <PreviewStat label="Consistency" value="Streak Days" />
              </div>
            </div>
            <div className="glass-soft p-5 space-y-3">
              <span className="eyebrow-label text-frost-400">28-Day Streak Calendar</span>
              <p className="text-xs text-ink-400">
                Visualizes every active day and Full-Clear day over the rolling 28-day window inside Evolution Timeline.
              </p>
              <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
                {Array.from({ length: 14 }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-7 rounded-lg border text-[10px] font-mono flex items-center justify-center ${
                      idx % 3 === 0 || idx === 13
                        ? 'border-ember-500/40 bg-ember-500/15 text-ink-100'
                        : 'border-white/10 bg-ink-950/60 text-ink-500'
                    }`}
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-soft p-5 flex items-center gap-4">
              <RankBadge rank={sampleRank} size="md" />
              <div className="space-y-1">
                <span className="eyebrow-label text-gold-400">Hunter Identity</span>
                <h4 className="font-display text-lg font-bold text-ink-100">Custom Portrait, Banner &amp; Gear</h4>
                <p className="text-xs text-ink-400">
                  Claim rank rewards as you cross thresholds and equip earned Titles, Avatar Frames, and Auras.
                </p>
              </div>
            </div>
            <div className="glass-soft p-5 space-y-2">
              <span className="eyebrow-label text-frost-400">Progression Archives</span>
              <p className="text-xs text-ink-300 leading-relaxed">
                Displays your Current Streak, Longest Streak, total training time, discipline average, earned honor badges, and recent daily logs in one personal dossier.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'challenges' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="glass-soft p-4 space-y-1.5">
              <span className="eyebrow-label text-frost-400">Daily Challenges</span>
              <p className="text-sm font-semibold text-ink-100">24-Hour Objectives</p>
              <p className="text-xs text-ink-400">
                Evaluated directly on today&apos;s quests and logged training (60–150 XP).
              </p>
            </div>
            <div className="glass-soft p-4 space-y-1.5">
              <span className="eyebrow-label text-ember-400">Weekly Missions</span>
              <p className="text-sm font-semibold text-ink-100">7-Day Execution</p>
              <p className="text-xs text-ink-400">
                Tracks 3 training sessions, 20 missions, or a 5-day active streak across the week.
              </p>
            </div>
            <div className="glass-soft p-4 space-y-1.5">
              <span className="eyebrow-label text-gold-400">Boss Trials &amp; Milestones</span>
              <p className="text-sm font-semibold text-ink-100">Multi-Stage Unlocks</p>
              <p className="text-xs text-ink-400">
                Requires verified totals across XP, workouts, full-clear days, and streaks to unlock exclusive gear.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="glass-soft p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-gold-400">
                <Award size={18} />
                <span className="eyebrow-label text-gold-400">Live Multi-Mode Standings</span>
              </div>
              <h4 className="font-display text-lg font-bold text-ink-100">
                Global All-Time · Weekly Rankings · Streak Leaders
              </h4>
              <p className="text-xs text-ink-300 leading-relaxed">
                Displays only real, participating STRYVEN accounts synced through Supabase. Toggle public visibility off anytime to delete your row immediately.
              </p>
            </div>
            <div className="glass-soft p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-ink-200 text-xs font-semibold">
                <Shield size={16} className="text-frost-400" />
                <span>Integrity &amp; Privacy Standards</span>
              </div>
              <ul className="space-y-1.5 text-xs text-ink-400">
                <li className="flex items-center gap-2">
                  <Flame size={13} className="text-ember-400 shrink-0" />
                  <span>Weekly standings automatically reset by ISO week key</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                  <span>Canonical Hunter Rank computed deterministically from XP</span>
                </li>
                <li className="flex items-center gap-2">
                  <Shield size={13} className="text-frost-400 shrink-0" />
                  <span>Full opt-out via Settings or Leaderboard privacy controls</span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PreviewStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-ink-950/70 p-2.5">
      <span className="eyebrow-label block text-[10px]">{label}</span>
      <strong className="mt-1 block text-xs font-semibold text-ink-100 tabular-nums truncate">{value}</strong>
    </div>
  );
}
