import { useState } from 'react';
import { BookOpen, Flame } from 'lucide-react';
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

type StudyTab = 'focus' | 'subjects' | 'analytics';

export function Study() {
  const {
    subjects,
    selectedSubjectId,
    addSubject,
    updateSubject,
    deleteSubject,
    goals,
    updateStudyGoals,
    sessions,
    analytics,
    activeTimer,
    elapsedSeconds,
    previewXp,
    previewQualifiesForXp,
    remainingDailyStudyXp,
    startSession,
    pauseSession,
    resumeSession,
    updateActiveNotes,
    updateActiveSubject,
    cancelSession,
    finishSession,
  } = useStudy();

  const [tab, setTab] = useState<StudyTab>('focus');

  function handleFinish() {
    const res = finishSession();
    if (res.tooShort) {
      toast({
        title: 'Session too short',
        message: 'Focus for at least 60 seconds to record a study session.',
        type: 'info',
      });
      return;
    }
    if (!res.recorded) {
      toast({
        title: 'Already logged',
        message: 'This study block was already saved.',
        type: 'info',
      });
      return;
    }
    if (res.xpAwarded > 0) {
      toast({
        title: 'Study session logged',
        message: `Saved ${formatStudyDuration(res.durationSeconds)} · +${res.xpAwarded} XP awarded.`,
        type: 'success',
      });
    } else {
      toast({
        title: 'Study time logged',
        message: `Saved ${formatStudyDuration(res.durationSeconds)} (blocks under 5 min log time only).`,
        type: 'success',
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Focus Engine"
        title="Study"
        description="Track timed deep-work blocks by subject, hit daily and weekly study targets, and earn verified focus XP."
        right={
          <div className="border border-white/[0.12] rounded-[4px] bg-ink-950/80 px-4 py-2.5 flex items-center gap-3 text-xs font-mono tabular-nums">
            <span className="flex items-center gap-1.5 text-accent-sec-400 font-bold">
              <BookOpen size={15} />
              <span>{analytics.todayMinutes}m today</span>
            </span>
            <span className="text-ink-600" aria-hidden="true">|</span>
            <span className="flex items-center gap-1.5 text-ink-200">
              <Flame size={14} className="text-accent-400" />
              <span>{analytics.studyStreak}d streak</span>
            </span>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          ariaLabel="Study workspace sections"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'focus', label: 'Focus Workbench' },
            { id: 'subjects', label: 'Subjects & Goals', badge: subjects.length },
            { id: 'analytics', label: 'Analytics', badge: sessions.length },
          ]}
        />
      </div>

      {tab === 'focus' && (
        <div className="space-y-6">
          {/* Unified 7/5 Monolith: Study Timer + Daily/Weekly Pace Targets */}
          <div className="sv-monolith grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] overflow-hidden">
            <div className="lg:col-span-7">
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
            <div className="lg:col-span-5">
              <StudyGoalsPanel
                goals={goals}
                analytics={analytics}
                onSaveGoals={updateStudyGoals}
              />
            </div>
          </div>

          <StudyHistoryList sessions={sessions} limit={10} />
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <StudySubjectsPanel
              subjects={subjects}
              breakdown={analytics.subjectBreakdown}
              selectedSubjectId={selectedSubjectId}
              onSelectSubject={(subj) => {
                updateActiveSubject(subj);
                toast({ title: 'Subject selected', message: `${subj.title} active on timer.`, type: 'info' });
              }}
              onAddSubject={addSubject}
              onUpdateSubject={updateSubject}
              onDeleteSubject={deleteSubject}
            />
          </div>
          <div className="lg:col-span-4 sv-panel">
            <StudyGoalsPanel
              goals={goals}
              analytics={analytics}
              onSaveGoals={updateStudyGoals}
            />
          </div>
        </div>
      )}

      {tab === 'analytics' && (
        <div className="stryven-study space-y-6">
          <StudyAnalyticsPanel analytics={analytics} />
          <StudyHistoryList sessions={sessions} limit={50} />
        </div>
      )}
    </div>
  );
}

export default Study;
