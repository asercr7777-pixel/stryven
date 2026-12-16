import { useState } from 'react';
import { BarChart3, CheckSquare, Clock, Flame, RotateCcw, TrendingUp } from 'lucide-react';
import type { StudyAnalytics } from '../../lib/study';
import { EmptyState } from '../ui/EmptyState';

interface StudyAnalyticsPanelProps {
  analytics: StudyAnalytics;
}

export function StudyAnalyticsPanel({ analytics }: StudyAnalyticsPanelProps) {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(
    Math.max(0, analytics.dailySeries14d.length - 1),
  );
  const safeIdx = Math.min(
    Math.max(0, selectedDayIdx),
    Math.max(0, analytics.dailySeries14d.length - 1),
  );
  const inspectedDay = analytics.dailySeries14d[safeIdx];
  const maxDayMinutes = Math.max(
    analytics.dailyGoalMinutes,
    30,
    ...analytics.dailySeries14d.map((d) => d.minutes),
  );

  return (
    <div className="space-y-6">
      {/* Top Telemetry Strip */}
      <div className="sv-panel grid grid-cols-2 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-white/[0.08] overflow-hidden">
        <MetricCell
          icon={<Flame size={15} />}
          label="Study Streak"
          value={`${analytics.studyStreak}d`}
          detail={`Best streak: ${analytics.bestStudyStreak}d`}
        />
        <MetricCell
          icon={<Clock size={15} />}
          label="Total Hours"
          value={`${analytics.totalHours}h`}
          detail={`${analytics.totalSessions} sessions`}
        />
        <MetricCell
          icon={<TrendingUp size={15} />}
          label="Avg Block"
          value={`${analytics.averageSessionMinutes}m`}
          detail={`${analytics.todayStudyXp} XP today`}
        />
        <MetricCell
          icon={<BarChart3 size={15} />}
          label="14D Active"
          value={`${analytics.consistency14dPercent}%`}
          detail={analytics.topSubject ? `Top: ${analytics.topSubject.title}` : 'No sessions yet'}
        />
        <MetricCell
          icon={<CheckSquare size={15} />}
          label="Tasks Done"
          value={`${analytics.tasksCompletedCount}`}
          detail={`${analytics.tasksPendingCount} pending`}
        />
        <MetricCell
          icon={<RotateCcw size={15} />}
          label="Reviews Logged"
          value={`${analytics.totalReviewsCompleted}`}
          detail={`${analytics.revisionsDueCount} due now`}
        />
      </div>

      {/* 14-Day Daily Focus Chart */}
      <section className="sv-panel p-5 sm:p-6 space-y-5" aria-label="14-day study chart">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow-label text-accent-sec-400">14-Day Focus Cadence</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Daily Focus Distribution</h2>
          </div>
          {inspectedDay && (
            <div className="border border-white/[0.12] rounded-[4px] bg-ink-950/75 px-3.5 py-2 text-xs font-mono tabular-nums flex flex-wrap items-center gap-3">
              <span className="text-ink-300">{inspectedDay.label}</span>
              <strong className="text-ink-100">{inspectedDay.minutes} min</strong>
              <span className="text-ink-400">{inspectedDay.sessions} sess</span>
              {inspectedDay.xp > 0 && <span className="text-accent-400">+{inspectedDay.xp} XP</span>}
            </div>
          )}
        </div>

        <div className="border border-white/[0.08] rounded-[4px] bg-ink-950/55 p-4">
          <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5 sm:gap-2 items-end h-44">
            {analytics.dailySeries14d.map((pt, idx) => {
              const heightPct =
                pt.minutes > 0 ? Math.max(8, Math.round((pt.minutes / maxDayMinutes) * 100)) : 3;
              const isSelected = idx === safeIdx;
              return (
                <button
                  key={pt.dateKey}
                  type="button"
                  onMouseEnter={() => setSelectedDayIdx(idx)}
                  onClick={() => setSelectedDayIdx(idx)}
                  aria-label={`${pt.label}: ${pt.minutes} minutes`}
                  className="group flex flex-col items-center justify-end h-full gap-1.5 focus-visible:outline-accent-sec-400"
                >
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-[2px] transition-all ${
                        pt.minutes === 0
                          ? 'bg-white/[0.06]'
                          : pt.goalMet
                            ? 'bg-accent-sec-400'
                            : isSelected
                              ? 'bg-accent-400'
                              : 'bg-accent-500/80 group-hover:bg-accent-sec-400'
                      } ${isSelected ? 'ring-1 ring-white/60' : ''}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-ink-500 hidden sm:block">
                    {idx % 2 === 0 || idx === analytics.dailySeries14d.length - 1
                      ? pt.label.split(' ')[1]
                      : ''}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink-400">
            <span>Daily target benchmark: {analytics.dailyGoalMinutes}m (electric-blue bars meet goal)</span>
            <span>
              {analytics.dailySeries14d[0]?.label} –{' '}
              {analytics.dailySeries14d[analytics.dailySeries14d.length - 1]?.label}
            </span>
          </div>
        </div>
      </section>

      {/* Subject Time Breakdown */}
      <section className="sv-panel overflow-hidden" aria-label="Subject time breakdown">
        <div className="p-5 sm:p-6 border-b border-white/[0.08]">
          <p className="eyebrow-label text-accent-400">Allocation</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Subject Breakdown</h2>
        </div>

        {analytics.subjectBreakdown.some((s) => s.totalMinutes > 0) ? (
          <div className="divide-y divide-white/[0.08]">
            {analytics.subjectBreakdown
              .filter((s) => s.totalMinutes > 0)
              .map((item) => (
                <div key={item.subjectId ?? item.title} className="p-4 sm:px-6 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-[2px] shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-sm text-ink-100">{item.title}</span>
                      {item.archived && <span className="font-mono text-ink-500">(archived)</span>}
                    </div>
                    <div className="font-mono tabular-nums text-ink-300 flex items-center gap-3">
                      <span>{item.totalMinutes}m total</span>
                      <span className="text-accent-sec-400">{item.sharePercent}% share</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-white/[0.06] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full rounded-[2px]"
                      style={{ width: `${Math.max(3, item.sharePercent)}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<BarChart3 size={19} />}
              title="No study time recorded yet"
              description="Finish your first timed focus block to populate subject analytics."
            />
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCell({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow-label">{label}</span>
        <span className="text-accent-sec-400">{icon}</span>
      </div>
      <div className="mt-1.5 font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
        {value}
      </div>
      <p className="mt-0.5 text-xs text-ink-400 truncate">{detail}</p>
    </div>
  );
}
