import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  classifyStudyRevisionDueState,
  classifyStudyTaskDueState,
  type StudyAnalytics,
  type StudyFocusRecommendation,
  type StudyGoals,
  type StudyRevision,
  type StudySubject,
  type StudyTask,
  type StudySession,
} from '../../lib/study';
import { StudyHistoryList } from './StudyHistoryList';
import { todayStr } from '../../store/defaults';
import { ProgressBar } from '../ui/ProgressBar';
import { StudyGoalsPanel } from './StudyGoalsPanel';
import { toast } from '../ui/Toast';

interface StudyOverviewTabProps {
  subjects: StudySubject[];
  tasks: StudyTask[];
  revisions: StudyRevision[];
  goals: StudyGoals;
  analytics: StudyAnalytics;
  sessions: StudySession[];
  recommendation: StudyFocusRecommendation | null;
  onSaveGoals: (patch: Partial<StudyGoals>) => void;
  onStartFocusFromRecommendation: (rec: StudyFocusRecommendation | null) => void;
  onStartTaskFocus: (task: StudyTask) => void;
  onToggleTask: (taskId: string) => Promise<void>;
  onRescheduleOverdue: () => Promise<number>;
  onMarkRevisionReviewed: (revisionId: string) => Promise<void>;
  onInspectSubject: (subject: StudySubject) => void;
  onNavigateTab: (tab: 'focus' | 'subjects' | 'planner' | 'progress') => void;
}

export function StudyOverviewTab({
  subjects,
  tasks,
  revisions,
  goals,
  analytics,
  sessions,
  recommendation,
  onSaveGoals,
  onStartFocusFromRecommendation,
  onStartTaskFocus,
  onToggleTask,
  onRescheduleOverdue,
  onMarkRevisionReviewed,
  onInspectSubject,
  onNavigateTab,
}: StudyOverviewTabProps) {
  const today = todayStr();
  const activeSubjects = subjects.filter((s) => !s.archived);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const breakdownMap = new Map(analytics.subjectBreakdown.map((b) => [b.subjectId ?? '', b]));

  const dueOrOverdueTasks = tasks
    .filter((t) => {
      const b = classifyStudyTaskDueState(t, today);
      return b === 'overdue' || b === 'due_today';
    })
    .slice(0, 6);

  const dueRevisions = revisions
    .filter((r) => classifyStudyRevisionDueState(r, today) !== 'upcoming')
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Row 1: Next Recommended Focus + Daily/Weekly Goals */}
      <div className="sv-monolith grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] overflow-hidden">
        <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-accent-sec-400">
              <Sparkles size={15} />
              <span className="eyebrow-label text-accent-sec-400">Next Priority Recommendation</span>
            </div>

            {recommendation ? (
              <>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink-100 leading-tight">
                  {recommendation.title}
                </h2>
                <p className="text-sm text-ink-300">{recommendation.subtitle}</p>
              </>
            ) : (
              <>
                <h2 className="font-display text-2xl font-bold text-ink-100">
                  Set Up Your Study Focus
                </h2>
                <p className="text-sm text-ink-300">
                  Add a subject or study task, or launch an unassigned Pomodoro/Stopwatch block immediately.
                </p>
              </>
            )}
          </div>

          {/* 3-stat quick ledger */}
          <div className="grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-4 text-start">
            <div>
              <span className="eyebrow-label block">Tasks Due</span>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink-100">
                {analytics.tasksDueTodayCount + analytics.tasksOverdueCount}
              </p>
            </div>
            <div>
              <span className="eyebrow-label block">Revisions Due</span>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink-100">
                {analytics.revisionsDueCount}
              </p>
            </div>
            <div>
              <span className="eyebrow-label block">Today Study</span>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink-100">
                {analytics.todayMinutes}m
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onStartFocusFromRecommendation(recommendation)}
              className="btn-primary"
            >
              <Play size={16} />
              <span>Start Focus Session</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('planner')}
              className="btn-ghost"
            >
              <span>Open Tasks &amp; Revisions</span>
              <ArrowRight size={15} className="rtl:rotate-180" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <StudyGoalsPanel goals={goals} analytics={analytics} onSaveGoals={onSaveGoals} />
        </div>
      </div>

      {/* Row 2: Due Tasks & Due Revisions Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Tasks Today / Overdue */}
        <section className="sv-panel overflow-hidden" aria-label="Due study tasks">
          <div className="p-4 sm:px-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckSquare size={16} className="text-accent-sec-400" />
              <h3 className="font-display text-base font-bold text-ink-100">Today &amp; Overdue Tasks</h3>
            </div>
            <div className="flex items-center gap-2">
              {analytics.tasksOverdueCount > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const moved = await onRescheduleOverdue();
                    toast({ title: 'Rescheduled', message: `${moved} overdue tasks moved to today.`, type: 'success' });
                  }}
                  className="btn-ghost !min-h-[40px] !px-3 text-xs text-accent-400"
                >
                  <CalendarClock size={13} />
                  <span>Move Overdue</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('planner')}
                className="min-h-[40px] inline-flex items-center px-2.5 rounded-md text-xs font-mono text-ink-400 hover:text-ink-100 hover:bg-white/[0.04] transition"
              >
                All ({tasks.length})
              </button>
            </div>
          </div>

          {dueOrOverdueTasks.length === 0 ? (
            <div className="p-5 text-xs text-ink-400">
              No overdue or due-today tasks. Add tasks inside the Tasks &amp; Revisions workspace.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {dueOrOverdueTasks.map((task) => {
                const subj = task.subjectId ? subjectMap.get(task.subjectId) : null;
                const bucket = classifyStudyTaskDueState(task, today);
                return (
                  <div key={task.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void onToggleTask(task.id)}
                      className="flex items-center gap-2.5 text-start min-w-0 flex-1"
                    >
                      <span className="h-5 w-5 shrink-0 rounded-[3px] border border-white/25 flex items-center justify-center text-transparent hover:border-accent-400">
                        <Check size={12} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink-100 truncate">{task.title}</p>
                        <p className="text-xs font-mono tabular-nums text-ink-400">
                          <span className={bucket === 'overdue' ? 'text-danger-400' : 'text-accent-sec-400'}>
                            {bucket === 'overdue' ? `Overdue (${task.dueDate})` : 'Due today'}
                          </span>
                          {subj ? ` · ${subj.title}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartTaskFocus(task)}
                      className="btn-ghost !min-h-[40px] !px-3 text-xs shrink-0"
                    >
                      <Play size={12} />
                      <span>Focus</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Due Revisions */}
        <section className="sv-panel overflow-hidden" aria-label="Due study revisions">
          <div className="p-4 sm:px-5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RotateCcw size={16} className="text-accent-400" />
              <h3 className="font-display text-base font-bold text-ink-100">Due Revisions</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('planner')}
              className="min-h-[40px] inline-flex items-center px-2.5 rounded-md text-xs font-mono text-ink-400 hover:text-ink-100 hover:bg-white/[0.04] transition"
            >
              Manage ({revisions.length})
            </button>
          </div>

          {dueRevisions.length === 0 ? (
            <div className="p-5 text-xs text-ink-400">
              No revisions scheduled for today or overdue. Add recall topics in Tasks &amp; Revisions.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {dueRevisions.map((rev) => {
                const subj = rev.subjectId ? subjectMap.get(rev.subjectId) : null;
                const bucket = classifyStudyRevisionDueState(rev, today);
                return (
                  <div key={rev.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-100 truncate">{rev.topic}</p>
                      <p className="text-xs font-mono tabular-nums text-ink-400">
                        <span className={bucket === 'overdue' ? 'text-danger-400' : 'text-accent-sec-400'}>
                          {bucket === 'overdue' ? `Overdue (${rev.nextReviewDate})` : 'Due today'}
                        </span>
                        {subj ? ` · ${subj.title}` : ''} · {rev.reviewCount} reviews
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void onMarkRevisionReviewed(rev.id);
                        toast({ title: 'Revision logged', type: 'success' });
                      }}
                      className="btn-primary !min-h-[40px] !px-3 text-xs shrink-0"
                    >
                      Reviewed
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Active Subjects Weekly Snapshot */}
      <section className="sv-panel overflow-hidden" aria-label="Active subjects overview">
        <div className="p-4 sm:px-5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen size={16} className="text-accent-sec-400" />
            <h3 className="font-display text-base font-bold text-ink-100">Active Subjects</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('subjects')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 rounded-md text-xs font-mono text-ink-400 hover:text-ink-100 hover:bg-white/[0.04] transition"
          >
            <span>Manage Subjects</span>
            <ArrowRight size={13} className="rtl:rotate-180" />
          </button>
        </div>

        {activeSubjects.length === 0 ? (
          <div className="p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-400">
            <span>No active subjects created yet. Create subjects to track weekly time targets.</span>
            <button
              type="button"
              onClick={() => onNavigateTab('subjects')}
              className="btn-ghost !min-h-[40px] text-xs"
            >
              Add Subject
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-white/[0.08]">
            {activeSubjects.slice(0, 6).map((subj) => {
              const stats = breakdownMap.get(subj.id);
              const wkMin = stats?.weeklyMinutes ?? 0;
              const pct = stats?.goalPercent ?? 0;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => onInspectSubject(subj)}
                  className="bg-ink-950/85 p-4 text-start hover:bg-white/[0.03] transition space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-[2px] shrink-0"
                      style={{ backgroundColor: subj.color }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-sm text-ink-100 truncate flex-1">{subj.title}</span>
                    <span className="font-mono text-xs uppercase text-ink-400">{subj.priority}</span>
                  </div>
                  <ProgressBar
                    value={pct}
                    label="Weekly Progress"
                    valueText={`${wkMin} / ${subj.weeklyTargetMinutes}m`}
                    compact
                    tone="accent"
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent sessions are visible on the default Overview, not hidden behind Analytics. */}
      <section className="study-overview-history" aria-label="Recent study sessions">
        <div className="study-overview-history-heading">
          <div>
            <span className="eyebrow-label">YOUR RECENT WORK</span>
            <h3>Study history</h3>
            <p>Your completed focus blocks, saved across devices.</p>
          </div>
          <button type="button" className="btn-ghost" onClick={() => onNavigateTab('progress')}>
            <span>Full history</span>
            <ArrowRight size={14} className="rtl:rotate-180" />
          </button>
        </div>
        <StudyHistoryList sessions={sessions} limit={5} />
      </section>
    </div>
  );
}
