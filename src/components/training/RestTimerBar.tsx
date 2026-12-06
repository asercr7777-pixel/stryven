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
    <section className="p-5 sm:p-6 flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock size={17} className="text-accent-sec-400" />
          <h2 className="font-display text-lg font-bold text-ink-100">Rest Timer</h2>
        </div>
        <strong className="font-mono text-2xl tabular-nums text-accent-sec-400">
          {formatTimerClock(restRemaining)}
        </strong>
      </div>

      <div className="border border-white/[0.1] rounded-[4px] grid grid-cols-4 divide-x divide-white/[0.08] overflow-hidden bg-ink-950/60">
        {[30, 60, 90, 120].map((seconds) => (
          <button
            key={seconds}
            type="button"
            className={`min-h-[44px] px-2 text-xs font-mono tabular-nums transition-colors disabled:opacity-50 ${
              restDuration === seconds
                ? 'bg-accent-sec-500/18 text-accent-sec-400 font-bold'
                : 'text-ink-300 hover:bg-white/[0.04] hover:text-ink-100'
            }`}
            onClick={() => onSelectDuration(seconds)}
            disabled={restRunning}
          >
            {seconds}s
          </button>
        ))}
      </div>

      <button
        type="button"
        className={`btn-ghost w-full ${
          restRunning ? '!border-accent-sec-400/50 !bg-accent-sec-500/12 text-accent-sec-400' : ''
        }`}
        onClick={restRunning ? onStop : onStart}
      >
        {restRunning ? 'Stop Rest' : `Start ${restDuration}s Rest`}
      </button>
    </section>
  );
}
