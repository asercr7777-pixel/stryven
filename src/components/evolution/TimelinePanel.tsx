import { Award, Dumbbell, Flame, History, TrendingUp } from 'lucide-react';
import { RANKS, type Rank } from '../../data/ranks';
import type { StreakDayCell } from '../../lib/streak';
import { EmptyState } from '../ui/EmptyState';

interface TimelineEvent {
  id: string;
  at: number;
  title: string;
  detail: string;
  kind: 'workout' | 'day' | 'honor';
}

interface TimelinePanelProps {
  today: string;
  lastActiveDate: string | null;
  streak: number;
  bestStreak: number;
  streakShield: number;
  streakCalendar: StreakDayCell[];
  activeDays28: number;
  xp: number;
  currentRank: Rank;
  nextRank: Rank | null;
  timelineEvents: TimelineEvent[];
}

export function TimelinePanel({
  today,
  lastActiveDate,
  streak,
  bestStreak,
  streakShield,
  streakCalendar,
  activeDays28,
  xp,
  currentRank,
  nextRank,
  timelineEvents,
}: TimelinePanelProps) {
  return (
    <div className="space-y-6">
      {/* 28-Day Streak Calendar & Continuity */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-accent-400">Streak Continuity</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">28-Day Consistency Calendar</h2>
            <p className="text-xs text-ink-400 mt-0.5">
              {lastActiveDate === today
                ? 'Today confirmed — streak continuity protected.'
                : 'Complete 1 quest or training session today to extend your streak.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center divide-x divide-white/[0.08] border border-white/[0.1] rounded-md bg-ink-950/60 text-xs font-mono tabular-nums overflow-hidden">
            <span className="px-3 py-2 text-ink-200">
              <Flame size={13} className="inline mr-1 text-accent-400" />
              {streak}d current
            </span>
            <span className="px-3 py-2 text-ink-300">Best: {bestStreak}d</span>
            <span className="px-3 py-2 text-accent-sec-400">
              {streakShield} shield{streakShield === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="grid" aria-label="28-day streak calendar">
          {streakCalendar.map((cell) => (
            <div
              key={cell.date}
              role="gridcell"
              title={`${cell.date}: ${cell.active ? `${cell.questsCount} quests, +${cell.xpGained} XP` : 'Inactive'}`}
              aria-label={`${cell.date}, ${cell.active ? `active, ${cell.questsCount} quests, ${cell.xpGained} XP` : 'inactive'}`}
              className={`rounded-md border p-2 text-center transition ${
                cell.isToday
                  ? cell.active
                    ? 'border-accent-400 bg-accent-500/20 ring-1 ring-accent-400/50'
                    : 'border-accent-sec-400/60 bg-ink-950/75'
                  : cell.fullClear
                    ? 'border-emerald-500/45 bg-emerald-500/18'
                    : cell.active
                      ? 'border-accent-500/35 bg-accent-500/12'
                      : 'border-white/[0.08] bg-ink-950/50 opacity-75'
              }`}
            >
              <span className="block font-mono text-xs uppercase text-ink-400">{cell.weekday}</span>
              <strong className="mt-0.5 block font-mono text-xs font-bold tabular-nums text-ink-100">
                {cell.dayNumber}
              </strong>
              <span
                className={`mt-1 mx-auto block h-1.5 w-1.5 rounded-full ${
                  cell.fullClear ? 'bg-emerald-400' : cell.active ? 'bg-accent-400' : 'bg-white/15'
                }`}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-ink-400 pt-2 border-t border-white/[0.08]">
          <span>{activeDays28}/28 active days in window</span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-white/20" /> Inactive
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent-400" /> Active
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Full Clear
            </span>
          </div>
        </div>
      </section>

      {/* Complete 20-Rank Ladder */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-gold-400">Complete Rank Ladder</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">All 20 Hunter Ranks</h2>
          </div>
          <TrendingUp size={19} className="text-gold-400" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-md overflow-hidden bg-ink-950/55">
          {RANKS.map((r) => {
            const reached = xp >= r.xpRequired;
            const isCurrent = currentRank.id === r.id;
            return (
              <div
                key={r.id}
                className={`p-3.5 transition ${
                  isCurrent
                    ? 'bg-accent-500/18'
                    : reached
                      ? 'bg-white/[0.02]'
                      : 'opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span style={{ color: r.color }} className="text-base" aria-hidden="true">
                    {r.emoji}
                  </span>
                  <span className="font-mono text-xs text-ink-400 tabular-nums">
                    {r.xpRequired >= 1000 ? `${Math.round(r.xpRequired / 1000)}k` : r.xpRequired} XP
                  </span>
                </div>
                <p className="mt-1.5 font-display text-xs font-bold text-ink-100 truncate">{r.name}</p>
              </div>
            );
          })}
        </div>

        {nextRank && (
          <p className="text-xs text-ink-400">
            Next rank threshold: <strong className="text-ink-100">{nextRank.name}</strong> at{' '}
            <span className="font-mono tabular-nums">{nextRank.xpRequired.toLocaleString()} XP</span>.
          </p>
        )}
      </section>

      {/* Chronological Log */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/[0.08]">
          <p className="eyebrow-label text-accent-sec-400">Chronological Log</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Recorded History</h2>
          <p className="text-xs text-ink-400 mt-0.5">Real sessions, full-clear days, and earned honors in order.</p>
        </div>

        {timelineEvents.length > 0 ? (
          <div className="divide-y divide-white/[0.08]">
            {timelineEvents.map((ev) => (
              <div key={ev.id} className="px-5 py-3.5 flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ink-950/70 text-accent-400 border border-white/[0.08]">
                  {ev.kind === 'workout' ? (
                    <Dumbbell size={16} />
                  ) : ev.kind === 'honor' ? (
                    <Award size={16} className="text-gold-400" />
                  ) : (
                    <Flame size={16} className="text-accent-sec-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-100 truncate">{ev.title}</p>
                  <p className="text-xs text-ink-400 truncate">{ev.detail}</p>
                </div>
                <span className="font-mono text-xs tabular-nums text-ink-400 shrink-0">
                  {new Date(ev.at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<History size={20} />}
              title="Timeline is ready"
              description="Your completed workouts, saved days, and earned milestones will appear here chronologically."
            />
          </div>
        )}
      </section>
    </div>
  );
}
