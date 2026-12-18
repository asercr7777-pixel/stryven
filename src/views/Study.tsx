import { useState } from 'react';
import { BookOpen, Clock3, Flame, Target, CalendarDays, Sparkles, Play, Pause, Square, ArrowRight, Timer, Clock, Zap } from 'lucide-react';
import { useStudy } from '../hooks/useStudy';
import { DAILY_STUDY_XP_CAP, formatStudyDuration, type StudySubject } from '../lib/study';
import { formatTimerClock } from '../lib/progression';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { ConfirmModal } from '../components/ui/Dialog';
import { StudyOverviewTab } from '../components/study/StudyOverviewTab';
import { StudyTimerDeck } from '../components/study/StudyTimerDeck';
import { StudyGoalsPanel } from '../components/study/StudyGoalsPanel';
import { StudySubjectsPanel } from '../components/study/StudySubjectsPanel';
import { StudyTasksPanel } from '../components/study/StudyTasksPanel';
import { StudyRevisionsPanel } from '../components/study/StudyRevisionsPanel';
import { StudyAnalyticsPanel } from '../components/study/StudyAnalyticsPanel';
import { StudyHistoryList } from '../components/study/StudyHistoryList';
import { SubjectDetailDrawer } from '../components/study/SubjectDetailDrawer';
import { toast } from '../components/ui/Toast';
import { triggerConfetti } from '../components/ui/Confetti';
import { getStudySessionDispatchFeedback } from '../lib/progressionDispatch';

type StudyTab = 'overview' | 'focus' | 'subjects' | 'planner' | 'progress';

export function Study() {
  const {
    subjects,
    activeSubjects,
    selectedSubjectId,
    addSubject,
    seedStarterSubjects,
    updateSubject,
    deleteSubject,
    tasks,
    addTask,
    updateTask,
    toggleTaskComplete,
    rescheduleOverdueTasks,
    deleteTask,
    revisions,
    addRevision,
    updateRevision,
    markRevisionReviewed,
    deleteRevision,
    goals,
    updateStudyGoals,
    sessions,
    analytics,
    recommendation,
    activeTimer,
    elapsedSeconds,
    remainingSeconds,
    previewXp,
    previewQualifiesForXp,
    remainingDailyStudyXp,
    startSession,
    startFocusForSubject,
    startFocusForTask,
    startFocusFromRecommendation,
    pauseSession,
    resumeSession,
    updateActiveNotes,
    updateActiveSubject,
    clearLinkedTask,
    setTimerMode,
    setPomodoroDurations,
    cancelSession,
    finishSession,
  } = useStudy();

  const [tab, setTab] = useState<StudyTab>('overview');
  const [inspectedSubjectId, setInspectedSubjectId] = useState<string | null>(null);
  const [externalEditSubject, setExternalEditSubject] = useState<StudySubject | null>(null);
  const [drawerDeleteTarget, setDrawerDeleteTarget] = useState<StudySubject | null>(null);

  const inspectedSubject = inspectedSubjectId
    ? subjects.find((s) => s.id === inspectedSubjectId) ?? null
    : null;
  const inspectedBreakdown = inspectedSubject
    ? analytics.subjectBreakdown.find((b) => b.subjectId === inspectedSubject.id)
    : undefined;

  async function handleFinish() {
    const res = finishSession();
    if ('skippedBreak' in res && res.skippedBreak) {
      toast({ title: 'Break ended', message: 'Focus timer ready for your next block.', type: 'info' });
      return;
    }
    if (res.tooShort) {
      toast({
        title: 'Session too short',
        message: 'Focus for at least 60 seconds to record a study session.',
        type: 'info',
      });
      return;
    }
    if (!res.recorded || !res.dispatchPromise) {
      toast({ title: 'Already logged', message: 'This study block was already saved.', type: 'info' });
      return;
    }
    const outcome = await res.dispatchPromise;
    const feedback = getStudySessionDispatchFeedback(outcome, {
      durationLabel: formatStudyDuration(res.durationSeconds),
      xpAwarded: res.xpAwarded,
    });
    if (!feedback) return;
    if (feedback.showConfetti) triggerConfetti(feedback.confettiCount);
    toast({
      title: feedback.title,
      message: feedback.message,
      type: feedback.type,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learning Intelligence"
        title="Study Command"
        description="Orchestrate subjects, tasks, spaced revisions, and timed Pomodoro or stopwatch blocks with verified XP progression."
        right={
          <div className="inline-flex items-center gap-2 rounded-md border border-white/[0.12] bg-ink-950/80 px-3.5 py-2 text-xs font-mono text-ink-200">
            {activeTimer.status === 'running' ? (
              <span className="study-live-dot" aria-hidden="true" />
            ) : (
              <Clock3 size={14} className="text-accent-sec-400" />
            )}
            <span>
              {activeTimer.phase === 'break'
                ? 'Break Window'
                : activeTimer.status === 'running'
                  ? 'Focus Session Live'
                  : activeTimer.status === 'paused'
                    ? 'Session Paused'
                    : 'Ready to Focus'}
            </span>
          </div>
        }
      />

      <section
        aria-label="Study overview"
        className="sv-monolith grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] overflow-hidden"
      >
        <article className="p-3.5 sm:p-5 space-y-2 bg-accent-500/[0.06] border-e border-white/[0.08] sm:border-e-0">
          <div className="flex items-center justify-between text-ink-400">
            <span className="eyebrow-label">Today&apos;s Focus</span>
            <Clock3 size={15} className="text-accent-400" />
          </div>
          <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
            {formatStudyDuration(analytics.todayMinutes * 60)}
          </strong>
          <div className="xp-bar-track !h-1.5">
            <div className="xp-bar-fill" style={{ width: `${analytics.dailyGoalPercent}%` }} />
          </div>
          <small className="block text-xs font-mono tabular-nums text-ink-400">
            {analytics.todayMinutes} / {analytics.dailyGoalMinutes} min
          </small>
        </article>

        <article className="p-3.5 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-ink-400">
            <span className="eyebrow-label">This Week</span>
            <CalendarDays size={15} className="text-accent-sec-400" />
          </div>
          <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
            {formatStudyDuration(analytics.weeklyMinutes * 60)}
          </strong>
          <div className="xp-bar-track !h-1.5">
            <div className="xp-bar-fill" style={{ width: `${analytics.weeklyGoalPercent}%` }} />
          </div>
          <small className="block text-xs font-mono tabular-nums text-ink-400">
            {analytics.weeklyMinutes} / {analytics.weeklyGoalMinutes} min
          </small>
        </article>

        <article className="p-3.5 sm:p-5 space-y-2 border-e border-white/[0.08] sm:border-e-0">
          <div className="flex items-center justify-between text-ink-400">
            <span className="eyebrow-label">Focus Streak</span>
            <Flame size={15} className="text-accent-400" />
          </div>
          <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
            {analytics.studyStreak} {analytics.studyStreak === 1 ? 'day' : 'days'}
          </strong>
          <small className="block text-xs font-mono tabular-nums text-ink-400">
            Best: {analytics.bestStudyStreak} {analytics.bestStudyStreak === 1 ? 'day' : 'days'}
          </small>
        </article>

        <article className="p-3.5 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-ink-400">
            <span className="eyebrow-label">Due Queue</span>
            <Target size={15} className="text-accent-400" />
          </div>
          <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
            {analytics.tasksDueTodayCount + analytics.tasksOverdueCount + analytics.revisionsDueCount}
          </strong>
          <small className="block text-xs font-mono tabular-nums text-ink-400">
            {analytics.totalSessions} {analytics.totalSessions === 1 ? 'block' : 'blocks'} · {analytics.averageSessionMinutes}m avg
          </small>
        </article>

        <article className="col-span-2 sm:col-span-1 p-3.5 sm:p-5 space-y-2">
          <div className="flex items-center justify-between text-ink-400">
            <span className="eyebrow-label">Total Focus</span>
            <BookOpen size={15} className="text-accent-sec-400" />
          </div>
          <strong className="block font-display text-xl sm:text-2xl font-bold tabular-nums text-ink-100">
            {formatStudyDuration(analytics.totalMinutes * 60)}
          </strong>
          <small className="block text-xs font-mono tabular-nums text-ink-400">
            {analytics.totalSessions} {analytics.totalSessions === 1 ? 'session' : 'sessions'} all time
          </small>
        </article>
      </section>

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="eyebrow-label text-accent-sec-400 block">Operating Workspace</span>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">
            Plan, execute, and review with precision.
          </h2>
        </div>
        <SegmentedTabs
          ariaLabel="Study workspace sections"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'overview', label: 'Overview' },
            { id: 'focus', label: 'Focus Timer', badge: activeTimer.status !== 'idle' ? 'LIVE' : undefined },
            { id: 'subjects', label: 'Subjects', badge: activeSubjects.length },
            {
              id: 'planner',
              label: 'Tasks & Revisions',
              badge: analytics.tasksPendingCount + analytics.revisionsDueCount,
            },
            { id: 'progress', label: 'Analytics', badge: sessions.length },
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Focus Timer Cockpit surfaced directly in Overview */}
          <section
            aria-label="Quick focus timer cockpit"
            className="study-timer-deck p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative overflow-hidden"
          >
            <div
              className={`absolute inset-x-0 top-0 h-[2px] ${
                activeTimer.status === 'running'
                  ? 'bg-gradient-to-r from-accent-sec-400 via-accent-400 to-accent-sec-400'
                  : 'bg-white/[0.06]'
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center gap-4 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-white/[0.12] bg-ink-950/85 font-mono text-ink-100">
                  {activeTimer.status === 'running' ? (
                    <span className="study-live-dot" aria-hidden="true" />
                  ) : (
                    <Clock3 size={18} className="text-accent-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="eyebrow-label text-accent-sec-400 block">
                    {activeTimer.phase === 'break'
                      ? 'Break Window'
                      : activeTimer.status === 'running'
                        ? 'Live Focus Clock'
                        : activeTimer.status === 'paused'
                          ? 'Session Paused'
                          : 'Quick Focus Deck'}
                  </span>
                  <div className="mt-0.5 flex items-baseline gap-3">
                    <strong className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.04em] tabular-nums text-ink-100">
                      {formatTimerClock(activeTimer.mode === 'pomodoro' ? remainingSeconds : elapsedSeconds)}
                    </strong>
                    <span className="text-xs font-mono tabular-nums text-ink-400 inline-flex items-center gap-1">
                      <Zap size={12} className="text-accent-400" />
                      {previewQualifiesForXp ? `+${previewXp} XP` : `${remainingDailyStudyXp}/${DAILY_STUDY_XP_CAP} cap`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center border border-white/[0.1] rounded-md overflow-hidden text-xs bg-ink-950/75">
                <button
                  type="button"
                  disabled={activeTimer.status !== 'idle'}
                  onClick={() => setTimerMode('pomodoro')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 font-semibold min-h-[40px] transition ${
                    activeTimer.mode === 'pomodoro' ? 'bg-accent-500/20 text-ink-100' : 'text-ink-400 hover:text-ink-200'
                  } disabled:opacity-70`}
                >
                  <Timer size={13} />
                  <span>Pomodoro</span>
                </button>
                <button
                  type="button"
                  disabled={activeTimer.status !== 'idle'}
                  onClick={() => setTimerMode('stopwatch')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 font-semibold min-h-[40px] transition ${
                    activeTimer.mode === 'stopwatch' ? 'bg-accent-500/20 text-ink-100' : 'text-ink-400 hover:text-ink-200'
                  } disabled:opacity-70`}
                >
                  <Clock size={13} />
                  <span>Stopwatch</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeTimer.status === 'idle' && (
                <button type="button" onClick={() => startSession()} className="btn-primary text-xs">
                  <Play size={15} />
                  <span>{activeTimer.mode === 'pomodoro' ? 'Start Pomodoro' : 'Start Focus'}</span>
                </button>
              )}
              {activeTimer.status === 'running' && (
                <button type="button" onClick={pauseSession} className="btn-ghost text-xs">
                  <Pause size={15} />
                  <span>Pause</span>
                </button>
              )}
              {activeTimer.status === 'paused' && (
                <button type="button" onClick={resumeSession} className="btn-primary text-xs">
                  <Play size={15} />
                  <span>Resume</span>
                </button>
              )}
              {activeTimer.status !== 'idle' && (
                <button type="button" onClick={handleFinish} className="btn-primary text-xs">
                  <Square size={14} />
                  <span>{activeTimer.phase === 'break' ? 'End Break' : 'Finish & Log'}</span>
                </button>
              )}
              <button type="button" onClick={() => setTab('focus')} className="btn-ghost text-xs">
                <span>Full Focus Deck</span>
                <ArrowRight size={14} className="rtl:rotate-180" />
              </button>
            </div>
          </section>

          <StudyOverviewTab
            subjects={subjects}
            tasks={tasks}
            revisions={revisions}
            goals={goals}
            analytics={analytics}
            sessions={sessions}
            recommendation={recommendation}
            onSaveGoals={updateStudyGoals}
            onStartFocusFromRecommendation={(rec) => {
              startFocusFromRecommendation(rec);
              setTab('focus');
            }}
            onStartTaskFocus={(task) => {
              startFocusForTask(task);
              setTab('focus');
            }}
            onToggleTask={toggleTaskComplete}
            onRescheduleOverdue={rescheduleOverdueTasks}
            onMarkRevisionReviewed={markRevisionReviewed}
            onInspectSubject={(subj) => setInspectedSubjectId(subj.id)}
            onNavigateTab={(next) => setTab(next)}
          />
        </div>
      )}

      {tab === 'focus' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 eyebrow-label text-accent-sec-400">
                <Sparkles size={14} />
                <span>Deep Work Session</span>
              </div>
              <StudyTimerDeck
                subjects={subjects}
                selectedSubjectId={selectedSubjectId}
                activeTimer={activeTimer}
                elapsedSeconds={elapsedSeconds}
                remainingSeconds={remainingSeconds}
                previewXp={previewXp}
                previewQualifiesForXp={previewQualifiesForXp}
                remainingDailyStudyXp={remainingDailyStudyXp}
                onSelectSubject={updateActiveSubject}
                onClearTask={clearLinkedTask}
                onSetMode={setTimerMode}
                onSetPomodoroDurations={setPomodoroDurations}
                onChangeNotes={updateActiveNotes}
                onStart={() => startSession()}
                onPause={pauseSession}
                onResume={resumeSession}
                onFinish={handleFinish}
                onCancel={cancelSession}
              />
            </div>

            <aside className="lg:col-span-4 sv-panel overflow-hidden">
              <StudyGoalsPanel goals={goals} analytics={analytics} onSaveGoals={updateStudyGoals} />
            </aside>
          </div>

          <section className="space-y-3" aria-label="Session history">
            <div className="flex items-end justify-between gap-2">
              <div>
                <span className="eyebrow-label block">Recent Work</span>
                <h3 className="mt-0.5 font-display text-lg font-bold text-ink-100">Session History</h3>
              </div>
              <span className="font-mono text-xs tabular-nums text-ink-400">{sessions.length} recorded blocks</span>
            </div>
            <StudyHistoryList sessions={sessions} limit={8} />
          </section>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <StudySubjectsPanel
              subjects={subjects}
              breakdown={analytics.subjectBreakdown}
              selectedSubjectId={selectedSubjectId}
              onInspectSubject={(subj) => setInspectedSubjectId(subj.id)}
              onStartSubjectFocus={(subj) => {
                startFocusForSubject(subj);
                setTab('focus');
              }}
              onSeedStarterSubjects={seedStarterSubjects}
              onAddSubject={addSubject}
              onUpdateSubject={updateSubject}
              onDeleteSubject={deleteSubject}
              externalEditSubject={externalEditSubject}
              onClearExternalEdit={() => setExternalEditSubject(null)}
            />
          </div>
          <div className="lg:col-span-4 sv-panel overflow-hidden">
            <StudyGoalsPanel goals={goals} analytics={analytics} onSaveGoals={updateStudyGoals} />
          </div>
        </div>
      )}

      {tab === 'planner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <StudyTasksPanel
              subjects={subjects}
              tasks={tasks}
              onAddTask={addTask}
              onUpdateTask={updateTask}
              onToggleComplete={toggleTaskComplete}
              onRescheduleOverdue={rescheduleOverdueTasks}
              onDeleteTask={deleteTask}
              onStartTaskFocus={(task) => {
                startFocusForTask(task);
                setTab('focus');
              }}
            />
          </div>
          <div className="lg:col-span-5">
            <StudyRevisionsPanel
              subjects={subjects}
              revisions={revisions}
              onAddRevision={addRevision}
              onUpdateRevision={updateRevision}
              onMarkReviewed={markRevisionReviewed}
              onDeleteRevision={deleteRevision}
            />
          </div>
        </div>
      )}

      {tab === 'progress' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-white/[0.08]">
            <div>
              <span className="eyebrow-label text-accent-sec-400">Performance Review</span>
              <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Understand your focus patterns.</h2>
            </div>
            <p className="text-xs text-ink-400 max-w-md">
              Use the 14-day trend and subject allocation to spot consistency gaps and decide what to study next.
            </p>
          </div>
          <StudyAnalyticsPanel analytics={analytics} />
          <StudyHistoryList sessions={sessions} limit={50} />
        </div>
      )}

      <SubjectDetailDrawer
        subject={inspectedSubject}
        breakdownItem={inspectedBreakdown}
        tasks={tasks}
        revisions={revisions}
        sessions={sessions}
        onClose={() => setInspectedSubjectId(null)}
        onStartSubjectFocus={(subj) => {
          startFocusForSubject(subj);
          setTab('focus');
        }}
        onStartTaskFocus={(task) => {
          startFocusForTask(task);
          setTab('focus');
        }}
        onToggleTask={toggleTaskComplete}
        onAddTask={addTask}
        onAddRevision={addRevision}
        onMarkRevisionReviewed={markRevisionReviewed}
        onEditSubject={(subj) => {
          setInspectedSubjectId(null);
          setTab('subjects');
          setExternalEditSubject(subj);
        }}
        onToggleArchive={async (subj) => {
          await updateSubject(subj.id, { archived: !subj.archived });
          toast({
            title: subj.archived ? 'Subject restored' : 'Subject archived',
            type: 'info',
          });
        }}
        onDeleteSubject={(subj) => {
          setInspectedSubjectId(null);
          setDrawerDeleteTarget(subj);
        }}
      />

      <ConfirmModal
        open={Boolean(drawerDeleteTarget)}
        onClose={() => setDrawerDeleteTarget(null)}
        onConfirm={() => {
          if (!drawerDeleteTarget) return;
          void deleteSubject(drawerDeleteTarget.id);
          toast({ title: 'Subject deleted', message: `${drawerDeleteTarget.title} removed.`, type: 'info' });
          setDrawerDeleteTarget(null);
        }}
        title="Delete Subject"
        message={
          drawerDeleteTarget
            ? `Delete "${drawerDeleteTarget.title}"? Past completed study sessions remain preserved in history.`
            : ''
        }
        confirmLabel="Delete Subject"
        danger
      />
    </div>
  );
}

export default Study;
