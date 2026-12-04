import { Clock } from 'lucide-react';
import { formatTimerClock } from '../../lib/progression';

interface RestTimerBarProps {
  restDuration: number;
  restRemaining: number;
  restRunning: boolean;
  onSelectDuration: (seconds: number) => void;
  onStart: () => void;
  onStop: () => void;
}

export function RestTimerBar({
  restDuration,
  restRemaining,
  restRunning,
  onSelectDuration,
  onStart,
  onStop,
}: RestTimerBarProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-accent-sec-400" />
          <h2 className="font-display text-lg font-bold text-ink-100">Rest Timer</h2>
        </div>
        <strong className="font-mono text-2xl tabular-nums text-accent-sec-400">
          {formatTimerClock(restRemaining)}
        </strong>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {[30, 60, 90, 120].map((seconds) => (
          <button
            key={seconds}
            type="button"
            className={`btn-ghost !px-2 text-xs font-mono tabular-nums ${
              restDuration === seconds ? '!border-accent-sec-400 !bg-accent-sec-500/15 text-accent-sec-400' : ''
            }`}
            onClick={() => onSelectDuration(seconds)}
            disabled={restRunning}
          >
            {seconds}s
          </button>
        ))}
      </div>

      <button type="button" className="btn-primary w-full" onClick={restRunning ? onStop : onStart}>
        {restRunning ? 'Stop Rest' : `Start ${restDuration}s Rest`}
      </button>
    </section>
  );
}
