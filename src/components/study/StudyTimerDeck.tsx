import { BookOpen, CheckSquare, Clock, Pause, Play, Square, Timer, X, Zap } from 'lucide-react';
import { formatTimerClock } from '../../lib/progression';
import {
  DAILY_STUDY_XP_CAP,
  STUDY_XP_MIN_SECONDS,
  type ActiveStudyTimerSnapshot,
  type StudySubject,
  type StudyTimerMode,
} from '../../lib/study';

interface StudyTimerDeckProps {
  subjects: StudySubject[];
  selectedSubjectId: string;
  activeTimer: ActiveStudyTimerSnapshot;
  elapsedSeconds: number;
  remainingSeconds: number;
  previewXp: number;
  previewQualifiesForXp: boolean;
  remainingDailyStudyXp: number;
  onSelectSubject: (subject: StudySubject | null) => void;
  onClearTask: () => void;
  onSetMode: (mode: StudyTimerMode) => void;
  onSetPomodoroDurations: (focusMin: number, breakMin: number) => void;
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
  remainingSeconds,
  previewXp,
  previewQualifiesForXp,
  remainingDailyStudyXp,
  onSelectSubject,
  onClearTask,
  onSetMode,
  onSetPomodoroDurations,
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
  const isPomodoro = activeTimer.mode === 'pomodoro';
  const isBreak = activeTimer.phase === 'break';

  const currentSubjectId = isIdle ? selectedSubjectId : (activeTimer.subjectId ?? '');
  const currentSubject = subjects.find((s) => s.id === currentSubjectId) ?? null;

  const secondsUntilXp = Math.max(0, STUDY_XP_MIN_SECONDS - elapsedSeconds);
  const untilXpMin = Math.floor(secondsUntilXp / 60);
  const untilXpSec = secondsUntilXp % 60;

  const displayedSeconds = isPomodoro ? remainingSeconds : elapsedSeconds;
  const totalPhaseSeconds = isBreak
    ? activeTimer.pomodoroBreakMinutes * 60
    : activeTimer.pomodoroFocusMinutes * 60;
  const pomodoroProgressPct = isPomodoro && totalPhaseSeconds > 0
    ? Math.min(100, Math.max(0, Math.round(((totalPhaseSeconds - remainingSeconds) / totalPhaseSeconds) * 100)))
    : 0;

  return (
    <section className="study-timer-deck p-5 sm:p-7 flex flex-col justify-between gap-6 h-full relative overflow-hidden" aria-label="Study session timer">
      <div
        className={`absolute inset-x-0 top-0 h-[2px] transition-colors ${
          isRunning
            ? 'bg-gradient-to-r from-accent-sec-400 via-accent-400 to-accent-sec-400'
            : isPaused
              ? 'bg-accent-400/55'
              : 'bg-white/[0.06]'
        }`}
        aria-hidden="true"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-white/[0.1] bg-ink-950/80 text-accent-sec-400">
            <BookOpen size={17} />
          </div>
          <div className="min-w-0">
            <span className="eyebrow-label text-accent-sec-400 block">
              {isBreak
                ? `Break Window · Cycle ${activeTimer.cyclesCompleted}`
                : isRunning
                  ? 'Live Focus Session'
                  : isPaused
                    ? 'Session Paused'
                    : 'Ready to Focus'}
            </span>
            <h2 className="font-display text-lg font-bold text-ink-100 truncate">
              {currentSubject ? currentSubject.title : 'Unassigned Focus'}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode toggle */}
          <div className="inline-flex items-center border border-white/[0.1] rounded-lg overflow-hidden text-xs bg-ink-950/70">
            <button
              type="button"
              disabled={!isIdle}
              onClick={() => onSetMode('pomodoro')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-semibold min-h-[36px] transition ${
                isPomodoro ? 'bg-accent-500/20 text-ink-100' : 'text-ink-400 hover:text-ink-200'
              } disabled:opacity-70`}
            >
              <Timer size={13} />
              <span>Pomodoro</span>
            </button>
            <button
              type="button"
              disabled={!isIdle}
              onClick={() => onSetMode('stopwatch')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-semibold min-h-[36px] transition ${
                !isPomodoro ? 'bg-accent-500/20 text-ink-100' : 'text-ink-400 hover:text-ink-200'
              } disabled:opacity-70`}
            >
              <Clock size={13} />
              <span>Stopwatch</span>
            </button>
          </div>

          <div className="flex items-center gap-2 border border-white/[0.1] rounded-[4px] bg-ink-950/75 px-3 py-1.5 text-xs font-mono tabular-nums min-h-[36px]">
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
      </div>

      {/* Linked Task Indicator */}
      {activeTimer.taskTitle && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-accent-sec-400/30 bg-accent-sec-500/[0.08] px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckSquare size={14} className="text-accent-sec-400 shrink-0" />
            <span className="font-mono uppercase text-xs tracking-[0.08em] text-accent-sec-400 shrink-0">
              Active Task:
            </span>
            <span className="font-semibold text-ink-100 truncate">{activeTimer.taskTitle}</span>
          </div>
          {isIdle && (
            <button
              type="button"
              onClick={onClearTask}
              aria-label="Clear linked task"
              className="text-ink-400 hover:text-ink-100 p-1 rounded"
            >
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {/* Subject selector & Pomodoro duration controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-7">
          <label htmlFor="study-subject-select" className="eyebrow-label text-ink-400 block mb-1.5">
            Active Subject
          </label>
          <div className="flex items-center gap-2">
            <span
              className="h-9 w-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: currentSubject?.color ?? '#3975E8' }}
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
              {subjects.filter((s) => !s.archived).map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.title}
                </option>
              ))}
              <option value="">Unassigned Focus</option>
            </select>
          </div>
        </div>

        <div className="sm:col-span-5 border border-white/[0.08] rounded-[4px] bg-ink-950/60 px-3.5 py-2.5 text-xs">
          {isPomodoro && isIdle ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="eyebrow-label text-ink-400 block mb-0.5">Focus (m)</span>
                <input
                  type="number"
                  min={5}
                  max={90}
                  className="input !h-8 !py-1 text-xs font-mono tabular-nums"
                  value={activeTimer.pomodoroFocusMinutes}
                  onChange={(e) =>
                    onSetPomodoroDurations(Number(e.target.value), activeTimer.pomodoroBreakMinutes)
                  }
                />
              </label>
              <label className="block">
                <span className="eyebrow-label text-ink-400 block mb-0.5">Break (m)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  className="input !h-8 !py-1 text-xs font-mono tabular-nums"
                  value={activeTimer.pomodoroBreakMinutes}
                  onChange={(e) =>
                    onSetPomodoroDurations(activeTimer.pomodoroFocusMinutes, Number(e.target.value))
                  }
                />
              </label>
            </div>
          ) : (
            <>
              <span className="eyebrow-label text-ink-400 block">XP Qualification</span>
              <p className="mt-0.5 font-mono tabular-nums text-ink-200">
                {isBreak
                  ? 'Break phase · rest before next block'
                  : previewQualifiesForXp
                    ? 'Qualified · 3 XP/min active'
                    : `${String(untilXpMin).padStart(2, '0')}:${String(untilXpSec).padStart(2, '0')} until XP unlocks`}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Hardware Digital Readout */}
      <div className="study-timer-readout border-y border-white/[0.1] bg-ink-950/80 py-8 sm:py-10 px-4 text-center rounded-[4px]">
        <div
          className="study-timer-digits font-mono text-5xl sm:text-6xl lg:text-7xl font-bold tracking-[0.06em] tabular-nums text-ink-100"
          aria-label={`${isPomodoro ? 'Remaining' : 'Elapsed'} study time ${formatTimerClock(displayedSeconds)}`}
        >
          {formatTimerClock(displayedSeconds)}
        </div>
        {isPomodoro && !isIdle && (
          <div className="mx-auto mt-3 max-w-xs h-1 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-sec-400 to-accent-400 transition-all duration-300"
              style={{ width: `${Math.max(2, pomodoroProgressPct)}%` }}
            />
          </div>
        )}
        <p className="mt-2.5 text-xs text-ink-400 font-mono tabular-nums">
          {isPomodoro
            ? isBreak
              ? `Break countdown · ${activeTimer.pomodoroFocusMinutes}m focus block next`
              : `Pomodoro ${activeTimer.pomodoroFocusMinutes}m focus / ${activeTimer.pomodoroBreakMinutes}m break · ${formatTimerClock(elapsedSeconds)} elapsed`
            : 'Sessions 60s+ log study time. Blocks 5m+ award 3 XP/min (up to 180 XP/session).'}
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
            <span>{isPomodoro ? 'Start Pomodoro' : 'Start Focus'}</span>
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
          <span>{isBreak ? 'End Break' : 'Finish & Log'}</span>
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
