import { Clock, Maximize2, Minimize2, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { formatTimerClock } from '../../lib/progression';

interface SessionTimerDeckProps {
  dayName: string;
  elapsed: number;
  running: boolean;
  startedAt: number | null;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onFinish: () => void;
}

export function SessionTimerDeck({
  dayName,
  elapsed,
  running,
  startedAt,
  focusMode,
  onToggleFocusMode,
  onStart,
  onPause,
  onReset,
  onFinish,
}: SessionTimerDeckProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-accent-400" />
          <h2 className="font-display text-lg font-bold text-ink-100">Workout Timer</h2>
          <span className="font-mono text-xs text-ink-400">· {dayName}</span>
        </div>
        <button
          type="button"
          onClick={onToggleFocusMode}
          aria-pressed={focusMode}
          className={`btn-ghost !min-h-[38px] px-3 text-xs ${
            focusMode ? '!border-accent-sec-400/50 !bg-accent-sec-500/15 text-accent-sec-400' : ''
          }`}
        >
          {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span>{focusMode ? 'Exit Focus' : 'Focus Mode'}</span>
        </button>
      </div>

      <div className="text-center py-2 sv-well">
        <div
          className="font-mono text-4xl sm:text-5xl font-bold tracking-wider tabular-nums text-ink-100 py-2"
          aria-label={`Elapsed workout time ${formatTimerClock(elapsed)}`}
        >
          {formatTimerClock(elapsed)}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-2.5">
        {!running ? (
          <button type="button" className="btn-primary" onClick={onStart}>
            <Play size={16} />
            <span>{elapsed > 0 ? 'Resume' : 'Start Session'}</span>
          </button>
        ) : (
          <button type="button" className="btn-ghost" onClick={onPause}>
            <Pause size={16} />
            <span>Pause</span>
          </button>
        )}
        <button
          type="button"
          className="btn-ghost"
          onClick={onReset}
          disabled={elapsed === 0 && startedAt === null}
        >
          <RotateCcw size={16} />
          <span>Reset</span>
        </button>
        <button
          type="button"
          className={startedAt === null ? 'btn-ghost' : 'btn-primary'}
          onClick={onFinish}
          disabled={startedAt === null}
        >
          <Square size={15} />
          <span>Finish &amp; Save</span>
        </button>
      </div>
    </section>
  );
}
