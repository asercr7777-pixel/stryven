import { useState } from 'react';
import { Flame, Clock3, Target, CalendarDays, Sparkles } from 'lucide-react';
import { useStudy } from '../hooks/useStudy';
import { formatStudyDuration } from '../lib/study';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { StudyTimerDeck } from '../components/study/StudyTimerDeck';
import { StudyGoalsPanel } from '../components/study/StudyGoalsPanel';
import { StudySubjectsPanel } from '../components/study/StudySubjectsPanel';
import { StudyAnalyticsPanel } from '../components/study/StudyAnalyticsPanel';
import { StudyHistoryList } from '../components/study/StudyHistoryList';
import { toast } from '../components/ui/Toast';
import { triggerConfetti } from '../components/ui/Confetti';

type StudyTab = 'focus' | 'subjects' | 'analytics';

export function Study() {
  const {
    subjects, selectedSubjectId, addSubject, updateSubject, deleteSubject,
    goals, updateStudyGoals, sessions, analytics, activeTimer, elapsedSeconds,
    previewXp, previewQualifiesForXp, remainingDailyStudyXp, startSession,
    pauseSession, resumeSession, updateActiveNotes, updateActiveSubject,
    cancelSession, finishSession,
  } = useStudy();
  const [tab, setTab] = useState<StudyTab>('focus');

  function handleFinish() {
    const res = finishSession();
    if (res.tooShort) {
      toast({ title: 'Session too short', message: 'Focus for at least 60 seconds to record a study session.', type: 'info' });
      return;
    }
    if (!res.recorded) {
      toast({ title: 'Already logged', message: 'This study block was already saved.', type: 'info' });
      return;
    }
    triggerConfetti(res.xpAwarded > 0 ? 38 : 20);
    toast({
      title: 'Study session logged',
      message: 'Saved ' + formatStudyDuration(res.durationSeconds) + (res.xpAwarded > 0 ? ' · +' + res.xpAwarded + ' XP awarded.' : ' · Time recorded.'),
      type: res.xpAwarded > 0 ? 'reward' : 'success',
      icon: res.xpAwarded > 0 ? '📚' : '✓',
    });
  }

  return (
    <div className="stryven-study-page space-y-7">
      <PageHeader
        eyebrow="Learning Intelligence / Focus Engine"
        title="Study Command"
        description="Turn focused time into measurable progress. Run sessions, build subject consistency, and understand where your study hours go."
        right={
          <div className="study-live-status">
            <span className={'study-live-dot ' + (activeTimer.status === 'running' ? 'is-live' : '')} />
            <span>{activeTimer.status === 'running' ? 'FOCUS SESSION LIVE' : activeTimer.status === 'paused' ? 'SESSION PAUSED' : 'READY TO FOCUS'}</span>
          </div>
        }
      />

      <section className="study-overview-grid" aria-label="Study overview">
        <article className="study-overview-card study-overview-primary">
          <div className="study-overview-icon"><Clock3 size={17} /></div>
          <span className="study-overview-label">TODAY'S FOCUS</span>
          <strong>{formatStudyDuration(analytics.todayMinutes * 60)}</strong>
          <div className="study-progress-track"><span style={{ width: analytics.dailyGoalPercent + '%' }} /></div>
          <small>{analytics.todayMinutes} / {analytics.dailyGoalMinutes} min daily target</small>
        </article>
        <article className="study-overview-card">
          <div className="study-overview-icon"><CalendarDays size={17} /></div>
          <span className="study-overview-label">THIS WEEK</span>
          <strong>{formatStudyDuration(analytics.weeklyMinutes * 60)}</strong>
          <div className="study-progress-track"><span style={{ width: analytics.weeklyGoalPercent + '%' }} /></div>
          <small>{analytics.weeklyMinutes} / {analytics.weeklyGoalMinutes} min weekly target</small>
        </article>
        <article className="study-overview-card">
          <div className="study-overview-icon"><Flame size={17} /></div>
          <span className="study-overview-label">FOCUS STREAK</span>
          <strong>{analytics.studyStreak}<em> days</em></strong>
          <small>Best streak: {analytics.bestStudyStreak} days</small>
        </article>
        <article className="study-overview-card">
          <div className="study-overview-icon"><Target size={17} /></div>
          <span className="study-overview-label">COMPLETED SESSIONS</span>
          <strong>{analytics.totalSessions}</strong>
          <small>{analytics.averageSessionMinutes} min average session</small>
        </article>
      </section>

      <div className="study-workspace-heading">
        <div>
          <span className="eyebrow-label text-accent-sec-400">YOUR LEARNING WORKSPACE</span>
          <h2>Build a consistent study rhythm.</h2>
        </div>
        <SegmentedTabs
          ariaLabel="Study workspace sections"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'focus', label: 'Focus', badge: sessions.length },
            { id: 'subjects', label: 'Subjects & Goals', badge: subjects.length },
            { id: 'analytics', label: 'Analytics' },
          ]}
        />
      </div>

      {tab === 'focus' && (
        <div className="study-focus-layout">
          <div className="study-timer-stage">
            <div className="study-section-kicker"><Sparkles size={14} /> DEEP WORK SESSION</div>
            <StudyTimerDeck
              subjects={subjects}
              selectedSubjectId={selectedSubjectId}
              activeTimer={activeTimer}
              elapsedSeconds={elapsedSeconds}
              previewXp={previewXp}
              previewQualifiesForXp={previewQualifiesForXp}
              remainingDailyStudyXp={remainingDailyStudyXp}
              onSelectSubject={updateActiveSubject}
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
              <span className="eyebrow-label">PACE & CONSISTENCY</span>
              <h3>Stay on target</h3>
              <p>Your goals update from completed sessions only.</p>
            </div>
            <StudyGoalsPanel goals={goals} analytics={analytics} onSaveGoals={updateStudyGoals} />
          </aside>
          <div className="study-history-stage">
            <div className="study-history-intro">
              <div><span className="eyebrow-label">YOUR RECENT WORK</span><h3>Session history</h3></div>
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
            onSelectSubject={(subj) => {
              updateActiveSubject(subj);
              toast({ title: 'Subject selected', message: subj.title + ' active on timer.', type: 'info' });
            }}
            onAddSubject={addSubject}
            onUpdateSubject={updateSubject}
            onDeleteSubject={deleteSubject}
          />
          <StudyGoalsPanel goals={goals} analytics={analytics} onSaveGoals={updateStudyGoals} />
        </div>
      )}

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="study-analytics-intro">
            <div><span className="eyebrow-label">PERFORMANCE REVIEW</span><h2>Understand your focus patterns.</h2></div>
            <p>Use the 14-day trend and subject allocation to spot consistency gaps and decide what to study next.</p>
          </div>
          <StudyAnalyticsPanel analytics={analytics} />
          <StudyHistoryList sessions={sessions} limit={50} />
        </div>
      )}
    </div>
  );
}

export default Study;
