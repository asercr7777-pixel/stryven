import { BookOpen, Pause, Play, Square, X, Zap } from 'lucide-react';
import { formatTimerClock } from '../../lib/progression';
import {
  DAILY_STUDY_XP_CAP,
  STUDY_XP_MIN_SECONDS,
  type ActiveStudyTimerSnapshot,
  type StudySubject,
} from '../../lib/study';

interface StudyTimerDeckProps {
  subjects: StudySubject[];
  selectedSubjectId: string;
  activeTimer: ActiveStudyTimerSnapshot;
  elapsedSeconds: number;
  previewXp: number;
  previewQualifiesForXp: boolean;
  remainingDailyStudyXp: number;
  onSelectSubject: (subject: StudySubject | null) => void;
  onChangeNotes: (notes: string) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onCancel: () => void;
}

export function StudyTimerDeck({
  subjects,
  selectedSubjectId,
  activeTimer,
  elapsedSeconds,
  previewXp,
  previewQualifiesForXp,
  remainingDailyStudyXp,
  onSelectSubject,
  onChangeNotes,
  onStart,
  onPause,
  onResume,
  onFinish,
  onCancel,
}: StudyTimerDeckProps) {
  const isRunning = activeTimer.status === 'running';
  const isPaused = activeTimer.status === 'paused';
  const isIdle = activeTimer.status === 'idle';
  const currentSubjectId = isIdle ? selectedSubjectId : (activeTimer.subjectId ?? '');
  const currentSubject = subjects.find((s) => s.id === currentSubjectId) ?? null;

  const secondsUntilXp = Math.max(0, STUDY_XP_MIN_SECONDS - elapsedSeconds);
  const untilXpMin = Math.floor(secondsUntilXp / 60);
  const untilXpSec = secondsUntilXp % 60;

  return (
    <section className="study-timer-deck p-5 sm:p-7 flex flex-col justify-between gap-6 h-full" aria-label="Study session timer">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-white/[0.1] bg-ink-950/80 text-accent-sec-400">
            <BookOpen size={17} />
          </div>
          <div className="min-w-0">
            <span className="eyebrow-label text-accent-sec-400 block">
              {isRunning ? 'Live Focus Session' : isPaused ? 'Session Paused' : 'Ready to Focus'}
            </span>
            <h2 className="font-display text-lg font-bold text-ink-100 truncate">
              {currentSubject ? currentSubject.title : 'Unassigned Focus'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 border border-white/[0.1] rounded-[4px] bg-ink-950/75 px-3 py-1.5 text-xs font-mono tabular-nums">
          <Zap size={14} className="text-accent-400" />
          <span className="text-ink-200">
            {previewQualifiesForXp ? `+${previewXp} XP` : '0 XP'}
          </span>
          <span className="text-ink-600" aria-hidden="true">|</span>
          <span className="text-ink-400">
            {remainingDailyStudyXp}/{DAILY_STUDY_XP_CAP} cap left
          </span>
        </div>
      </div>

      {/* Subject selector */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-7">
          <label htmlFor="study-subject-select" className="eyebrow-label text-ink-400 block mb-1.5">
            Active Subject
          </label>
          <div className="flex items-center gap-2">
            <span
              className="h-9 w-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: currentSubject?.color ?? '#38bdf8' }}
              aria-hidden="true"
            />
            <select
              id="study-subject-select"
              className="input flex-1"
              value={currentSubjectId}
              onChange={(e) => {
                const chosen = subjects.find((s) => s.id === e.target.value) ?? null;
                onSelectSubject(chosen);
              }}
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.title}
                </option>
              ))}
              <option value="">Unassigned Focus</option>
            </select>
          </div>
        </div>

        <div className="sm:col-span-5 border border-white/[0.08] rounded-[4px] bg-ink-950/60 px-3.5 py-2.5 text-xs">
          <span className="eyebrow-label text-ink-400 block">XP Qualification</span>
          <p className="mt-0.5 font-mono tabular-nums text-ink-200">
            {previewQualifiesForXp
              ? 'Qualified · 3 XP/min active'
              : `${String(untilXpMin).padStart(2, '0')}:${String(untilXpSec).padStart(2, '0')} until XP unlocks`}
          </p>
        </div>
      </div>

      {/* Hardware Digital Readout */}
      <div className="study-timer-readout border-y border-white/[0.1] bg-ink-950/80 py-8 sm:py-10 px-4 text-center rounded-[4px]">
        <div
          className="study-timer-digits font-mono text-5xl sm:text-6xl lg:text-7xl font-bold tracking-[0.06em] tabular-nums text-ink-100"
          aria-label={`Elapsed study time ${formatTimerClock(elapsedSeconds)}`}
        >
          {formatTimerClock(elapsedSeconds)}
        </div>
        <p className="mt-2 text-xs text-ink-400">
          Sessions 60s+ log study time. Blocks 5m+ award 3 XP/min (up to 180 XP/session).
        </p>
      </div>

      {/* Session Notes */}
      <div>
        <label htmlFor="study-session-notes" className="eyebrow-label text-ink-400 block mb-1.5">
          Session Notes (optional)
        </label>
        <textarea
          id="study-session-notes"
          rows={2}
          maxLength={500}
          className="input !h-auto py-2.5 resize-none text-xs"
          placeholder="Outline the chapter, problem set, or objective for this focus block…"
          value={activeTimer.notes}
          onChange={(e) => onChangeNotes(e.target.value)}
        />
      </div>

      {/* Primary Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {isIdle && (
          <button type="button" onClick={onStart} className="btn-primary flex-1 sm:flex-none">
            <Play size={16} />
            <span>Start Focus</span>
          </button>
        )}
        {isRunning && (
          <button type="button" onClick={onPause} className="btn-ghost flex-1 sm:flex-none">
            <Pause size={16} />
            <span>Pause</span>
          </button>
        )}
        {isPaused && (
          <button type="button" onClick={onResume} className="btn-primary flex-1 sm:flex-none">
            <Play size={16} />
            <span>Resume</span>
          </button>
        )}

        <button
          type="button"
          onClick={onFinish}
          disabled={isIdle}
          className={isRunning || isPaused ? 'btn-primary flex-1 sm:flex-none' : 'btn-ghost flex-1 sm:flex-none'}
        >
          <Square size={15} />
          <span>Finish &amp; Log</span>
        </button>

        {!isIdle && (
          <button type="button" onClick={onCancel} className="btn-ghost text-ink-300">
            <X size={15} />
            <span>Discard</span>
          </button>
        )}
      </div>
    </section>
  );
}
