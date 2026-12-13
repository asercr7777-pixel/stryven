import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Flame, Clock3, Target, CalendarDays, Sparkles } from 'lucide-react';
import { useStudy } from '../hooks/useStudy';
import { formatStudyDuration, type StudySubject } from '../lib/study';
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

  function handleFinish() {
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
    if (!res.recorded) {
      toast({ title: 'Already logged', message: 'This study block was already saved.', type: 'info' });
      return;
    }
    triggerConfetti(res.xpAwarded > 0 ? 38 : 20);
    toast({
      title: 'Study session logged',
      message:
        'Saved ' +
        formatStudyDuration(res.durationSeconds) +
        (res.xpAwarded > 0 ? ' · +' + res.xpAwarded + ' XP awarded.' : ' · Time recorded.'),
      type: res.xpAwarded > 0 ? 'reward' : 'success',
      icon: res.xpAwarded > 0 ? '📚' : '✓',
    });
  }

  return (
    <div className="stryven-study-page ascension-study space-y-7">
      <PageHeader
        eyebrow="Learning Intelligence / Study v3"
        title="Study Command"
        description="Orchestrate subjects, tasks, spaced revisions, and timed Pomodoro or stopwatch blocks with real XP progression."
        right={
          <div className="study-live-status">
            <span className={'study-live-dot ' + (activeTimer.status === 'running' ? 'is-live' : '')} />
            <span>
              {activeTimer.phase === 'break'
                ? 'BREAK WINDOW'
                : activeTimer.status === 'running'
                  ? 'FOCUS SESSION LIVE'
                  : activeTimer.status === 'paused'
                    ? 'SESSION PAUSED'
                    : 'READY TO FOCUS'}
            </span>
          </div>
        }
      />

      <section className="study-overview-grid" aria-label="Study overview">
        <article className="study-overview-card study-overview-primary">
          <div className="study-overview-icon">
            <Clock3 size={17} />
          </div>
          <span className="study-overview-label">TODAY&apos;S FOCUS</span>
          <strong>{formatStudyDuration(analytics.todayMinutes * 60)}</strong>
          <div className="study-progress-track">
            <span style={{ width: analytics.dailyGoalPercent + '%' }} />
          </div>
          <small>
            {analytics.todayMinutes} / {analytics.dailyGoalMinutes} min daily target
          </small>
        </article>
        <article className="study-overview-card">
          <div className="study-overview-icon">
            <CalendarDays size={17} />
          </div>
          <span className="study-overview-label">THIS WEEK</span>
          <strong>{formatStudyDuration(analytics.weeklyMinutes * 60)}</strong>
          <div className="study-progress-track">
            <span style={{ width: analytics.weeklyGoalPercent + '%' }} />
          </div>
          <small>
            {analytics.weeklyMinutes} / {analytics.weeklyGoalMinutes} min weekly target
          </small>
        </article>
        <article className="study-overview-card">
          <div className="study-overview-icon">
            <Flame size={17} />
          </div>
          <span className="study-overview-label">FOCUS STREAK</span>
          <strong>
            {analytics.studyStreak}
            <em> days</em>
          </strong>
          <small>Best streak: {analytics.bestStudyStreak} days</small>
        </article>
        <article className="study-overview-card">
          <div className="study-overview-icon">
            <Target size={17} />
          </div>
          <span className="study-overview-label">TASKS &amp; REVIEWS DUE</span>
          <strong>{analytics.tasksDueTodayCount + analytics.tasksOverdueCount + analytics.revisionsDueCount}</strong>
          <small>
            {analytics.totalSessions} completed blocks · {analytics.averageSessionMinutes}m avg
          </small>
        </article>
        <article className="study-overview-card study-overview-total">
          <div className="study-overview-icon">
            <BookOpen size={17} />
          </div>
          <span className="study-overview-label">TOTAL FOCUS</span>
          <strong>{formatStudyDuration(analytics.totalMinutes * 60)}</strong>
          <small>{analytics.totalSessions} completed sessions · all time</small>
        </article>
      </section>

      <div className="study-workspace-heading">
        <div>
          <span className="eyebrow-label text-accent-sec-400">LEARNING OPERATING WORKSPACE</span>
          <h2>Plan, execute, and review with precision.</h2>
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
      )}

      {tab === 'focus' && (
        <div className="study-focus-layout">
          <div className="study-timer-stage">
            <div className="study-section-kicker">
              <Sparkles size={14} /> DEEP WORK SESSION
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
          <aside className="study-goals-rail">
            <div className="study-rail-heading">
              <span className="eyebrow-label">PACE &amp; CONSISTENCY</span>
              <h3>Stay on target</h3>
              <p>Your goals update from completed sessions only.</p>
            </div>
            <StudyGoalsPanel goals={goals} analytics={analytics} onSaveGoals={updateStudyGoals} />
          </aside>
          <div className="study-history-stage">
            <div className="study-history-intro">
              <div>
                <span className="eyebrow-label">YOUR RECENT WORK</span>
                <h3>Session history</h3>
              </div>
              <span>{sessions.length} recorded blocks</span>
            </div>
            <StudyHistoryList sessions={sessions} limit={8} />
          </div>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="study-subjects-layout">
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
          <div className="sv-panel overflow-hidden">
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
          <div className="study-analytics-intro">
            <div>
              <span className="eyebrow-label">PERFORMANCE REVIEW</span>
              <h2>Understand your focus patterns.</h2>
            </div>
            <p>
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
