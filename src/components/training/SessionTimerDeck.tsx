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
    <section className="flex flex-col justify-between gap-5 p-5 sm:p-6 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock size={17} className="text-accent-400" />
          <h2 className="font-display text-lg font-bold text-ink-100">Workout Timer</h2>
          <span className="font-mono text-xs text-ink-400">· {dayName}</span>
        </div>
        <button
          type="button"
          onClick={onToggleFocusMode}
          aria-pressed={focusMode}
          className={`btn-ghost px-3 text-xs ${
            focusMode ? '!border-accent-sec-400/50 !bg-accent-sec-500/15 text-accent-sec-400' : ''
          }`}
        >
          {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span>{focusMode ? 'Exit Focus' : 'Focus Mode'}</span>
        </button>
      </div>

      {/* Hardware Digital Readout */}
      <div className="border-y border-white/[0.1] bg-ink-950/75 py-4 text-center rounded-lg">
        <div
          className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.06em] tabular-nums text-ink-100"
          aria-label={`Elapsed workout time ${formatTimerClock(elapsed)}`}
        >
          {formatTimerClock(elapsed)}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {!running ? (
          <button type="button" className="btn-primary col-span-2" onClick={onStart}>
            <Play size={16} />
            <span>{elapsed > 0 ? 'Resume Session' : 'Start Session'}</span>
          </button>
        ) : (
          <button type="button" className="btn-ghost col-span-2" onClick={onPause}>
            <Pause size={16} />
            <span>Pause Session</span>
          </button>
        )}
        <button
          type="button"
          className="btn-ghost w-full"
          onClick={onReset}
          disabled={elapsed === 0 && startedAt === null}
        >
          <RotateCcw size={16} />
          <span>Reset</span>
        </button>
        <button
          type="button"
          className={`${running && startedAt !== null ? 'btn-primary' : 'btn-ghost'} w-full`}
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
