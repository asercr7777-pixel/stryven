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
import { SegmentedTabs } from '../ui/SegmentedTabs';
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

const PREVIEW_TABS: { id: PreviewTabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'quests', label: 'Quests', icon: Target },
  { id: 'training', label: 'Training', icon: Dumbbell },
  { id: 'evolution', label: 'Evolution', icon: TrendingUp },
  { id: 'profile', label: 'Hunter Profile', icon: UserRound },
  { id: 'challenges', label: 'Challenges', icon: Trophy },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'leaderboard', label: 'Leaderboard', icon: Medal },
];

export function LandingPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('dashboard');
  const [sampleDone, setSampleDone] = useState<Record<string, boolean>>({ [CORE_TASKS[0]?.id ?? 'sleep']: true });
  const starterRank = RANKS[0];
  const sampleRank = RANKS[3];

  const toggleSampleQuest = (id: string) => {
    setSampleDone((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="sv-panel p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <span className="eyebrow-label text-accent-sec-400">Interactive Workspace Preview · 8/8 Modules</span>
          <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink-100">
            Inside the Obsidian Console
          </h3>
        </div>
        <p className="text-xs text-ink-400 max-w-md">
          Inspect all eight modules using STRYVEN&apos;s actual ranks, quests, themes, and workout split. Zero synthetic leaderboards.
        </p>
      </div>

      <SegmentedTabs
        ariaLabel="Application module previews"
        items={PREVIEW_TABS.map((tab) => {
          const Icon = tab.icon;
          return { id: tab.id, label: tab.label, icon: <Icon size={15} /> };
        })}
        value={activeTab}
        onChange={setActiveTab}
        className="w-full"
      />

      <div className="rounded-2xl border border-white/[0.1] bg-ink-950/90 p-4 sm:p-6">
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 sv-well p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="eyebrow-label text-accent-400">Command Deck</span>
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
            <div className="lg:col-span-5 sv-well p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow-label text-accent-sec-400">Today&apos;s Mission Board</span>
                <span className="text-xs text-ink-400 font-mono">Click to toggle</span>
              </div>
              <div className="space-y-2">
                {CORE_TASKS.slice(0, 3).map((t) => {
                  const done = Boolean(sampleDone[t.id]);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleSampleQuest(t.id)}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs text-left transition ${
                        done
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-ink-200'
                          : 'border-white/10 bg-ink-950/75 text-ink-100 hover:border-accent-400/35'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {done ? (
                          <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                        ) : (
                          <Circle size={15} className="text-ink-400 shrink-0" />
                        )}
                        <span className="truncate font-medium">{t.label}</span>
                      </span>
                      <span className="font-mono text-accent-400 shrink-0 tabular-nums">+{t.points} XP</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'quests' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="sv-well p-5 space-y-3">
              <span className="eyebrow-label text-accent-400">Main Quests (Core Defaults)</span>
              <p className="text-xs text-ink-400">
                Toggle, reorder, edit XP (0–200 XP cap), or add new core commitments that reset daily at midnight.
              </p>
              <div className="space-y-2">
                {CORE_TASKS.slice(0, 4).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-ink-950/75 px-3 py-2 text-xs"
                  >
                    <span className="text-ink-100 font-medium">{t.label}</span>
                    <span className="font-mono text-accent-400 tabular-nums">+{t.points} XP</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="sv-well p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <span className="eyebrow-label text-accent-sec-400">Extra Quests &amp; Ledger Filters</span>
                <p className="text-xs text-ink-300 leading-relaxed">
                  Add custom Extra Quests for project blocks, study hours, or personal habits. Filter cleanly across All, Pending, and Completed states.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-ink-950/75 p-3.5 text-xs text-ink-300 space-y-1">
                <p className="font-semibold text-ink-100">Anti-Inflation Guardrail</p>
                <p>Each quest awards XP once per calendar day after confirmation and is strictly capped at 200 XP.</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'training' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 sv-well p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="eyebrow-label text-accent-sec-400">6-Day Split Architecture</span>
                <span className="font-mono text-xs text-ink-300">150 XP / qualifying day</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {WORKOUT_SPLIT.map((day) => (
                  <div key={day.id} className="rounded-xl border border-white/10 bg-ink-950/75 p-3 space-y-1">
                    <p className="text-xs font-bold text-ink-100">{day.name}</p>
                    <p className="text-xs text-ink-400">{day.description}</p>
                    <p className="text-xs font-mono text-accent-sec-400 pt-1">
                      {day.sections.map((s) => s.name).join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-ink-400">
                Days 1–6 support custom day names, exercise creation, set/rep edits, Focus Mode, and full history logs.
              </p>
            </div>
            <div className="lg:col-span-5 sv-well p-5 flex flex-col justify-between gap-3">
              <span className="eyebrow-label text-accent-400">Integrated Session Timers</span>
              <div className="rounded-xl border border-white/10 bg-ink-950/75 p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-mono text-ink-400 block">Workout Clock</span>
                  <strong className="font-mono text-xl font-bold tabular-nums text-ink-100">00:45:00</strong>
                </div>
                <Clock3 size={20} className="text-accent-400" />
              </div>
              <p className="text-xs text-ink-400">
                Includes live rest timer countdowns, completed-sets logging, and 30-second minimum verification for daily XP.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'evolution' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="sv-well p-5 space-y-3">
              <span className="eyebrow-label text-accent-400">Analytics &amp; Skill Tree</span>
              <p className="text-xs text-ink-300 leading-relaxed">
                Explore 7, 14, and 30-day charts covering XP Earned, Quests Completed, Training Sessions, and Minutes—plus a connected skill tree.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <PreviewStat label="Strength" value="Session Count" />
                <PreviewStat label="Endurance" value="Logged Hours" />
                <PreviewStat label="Discipline" value="Quest Avg %" />
                <PreviewStat label="Consistency" value="Streak Days" />
              </div>
            </div>
            <div className="sv-well p-5 space-y-3">
              <span className="eyebrow-label text-accent-sec-400">28-Day Streak Calendar</span>
              <p className="text-xs text-ink-400">
                Visualizes every active day and Full-Clear day over the rolling 28-day window alongside all 20 rank milestones.
              </p>
              <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
                {Array.from({ length: 14 }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-8 rounded-lg border text-xs font-mono flex items-center justify-center ${
                      idx % 3 === 0 || idx === 13
                        ? 'border-accent-400/40 bg-accent-500/15 text-ink-100'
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
            <div className="sv-well p-5 flex items-center gap-4">
              <RankBadge rank={sampleRank} size="md" />
              <div className="space-y-1">
                <span className="eyebrow-label text-gold-400">Hunter Identity</span>
                <h4 className="font-display text-lg font-bold text-ink-100">Custom Portrait, Banner &amp; Loadout</h4>
                <p className="text-xs text-ink-400">
                  Claim rank rewards at each threshold and equip earned Titles, Avatar Frames, and Auras.
                </p>
              </div>
            </div>
            <div className="sv-well p-5 space-y-2.5">
              <span className="eyebrow-label text-accent-sec-400">Progression Archives</span>
              <p className="text-xs text-ink-300 leading-relaxed">
                Inline profile editing paired with Current Streak, Longest Streak, training volume, discipline average, and honor badge archives.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'challenges' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="sv-well p-4 space-y-2">
              <span className="eyebrow-label text-accent-sec-400">Daily Challenges</span>
              <p className="text-sm font-semibold text-ink-100">24-Hour Objectives</p>
              <p className="text-xs text-ink-400">
                Evaluated directly on today&apos;s quests and logged training (60–150 XP).
              </p>
              <ProgressBar value={2} max={3} compact />
            </div>
            <div className="sv-well p-4 space-y-2">
              <span className="eyebrow-label text-accent-400">Weekly Missions</span>
              <p className="text-sm font-semibold text-ink-100">7-Day Execution</p>
              <p className="text-xs text-ink-400">
                Tracks 3 training sessions, 20 missions, or a 5-day active streak across the week.
              </p>
              <ProgressBar value={3} max={5} compact tone="emerald" />
            </div>
            <div className="sv-well p-4 space-y-2">
              <span className="eyebrow-label text-gold-400">Boss Trials &amp; Milestones</span>
              <p className="text-sm font-semibold text-ink-100">Multi-Stage Unlocks</p>
              <p className="text-xs text-ink-400">
                Requires verified XP, workouts, full-clear days, and streaks to unlock exclusive gear.
              </p>
              <ProgressBar value={1} max={1} compact tone="gold" />
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="sv-well p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sliders size={16} className="text-accent-400" />
                <span className="eyebrow-label text-accent-400">8 Obsidian Themes &amp; Canvas Calibration</span>
              </div>
              <p className="text-xs text-ink-300 leading-relaxed">
                Switch between Void, Nexus, Eclipse, Titan, Forge, Shogun, Rogue, and Overdrive palettes, or upload a custom backdrop with 0–4px blur, darken, and brightness sliders.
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
                    className="rounded-lg border border-white/10 bg-ink-950/75 px-2.5 py-2 flex items-center gap-2 text-xs text-ink-200"
                  >
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: t.hex }} />
                    <span className="truncate">{t.name}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="sv-well p-5 space-y-3">
              <span className="eyebrow-label text-accent-sec-400">Privacy, Accessibility &amp; Data</span>
              <ul className="space-y-2 text-xs text-ink-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Reduced Motion, High Contrast &amp; Compact Density modes</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Instant Global Leaderboard visibility opt-out switch</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  <span>Manual cloud sync trigger &amp; full progression reset guard</span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="sv-well p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-gold-400">
                <Award size={18} />
                <span className="eyebrow-label text-gold-400">Live Multi-Mode Standings</span>
              </div>
              <h4 className="font-display text-lg font-bold text-ink-100">
                Global All-Time · Weekly Rankings · Streak Leaders
              </h4>
              <p className="text-xs text-ink-300 leading-relaxed">
                Displays only real participating STRYVEN accounts synced through Supabase. Toggle public visibility off anytime to remove your row immediately.
              </p>
            </div>
            <div className="sv-well p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-ink-200 text-xs font-semibold">
                <Shield size={16} className="text-accent-sec-400" />
                <span>Integrity &amp; Privacy Standards</span>
              </div>
              <ul className="space-y-1.5 text-xs text-ink-400">
                <li className="flex items-center gap-2">
                  <Flame size={13} className="text-accent-400 shrink-0" />
                  <span>Weekly standings automatically reset by ISO week key</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                  <span>Canonical Hunter Rank computed deterministically from XP</span>
                </li>
                <li className="flex items-center gap-2">
                  <Shield size={13} className="text-accent-sec-400 shrink-0" />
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
    <div className="rounded-xl border border-white/10 bg-ink-950/75 p-3">
      <span className="eyebrow-label block">{label}</span>
      <strong className="mt-1 block text-xs font-semibold text-ink-100 tabular-nums truncate">{value}</strong>
    </div>
  );
}
