interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  ariaLabel?: string;
  valueText?: string;
  compact?: boolean;
  tone?: 'accent' | 'gold' | 'emerald';
}

export function ProgressBar({
  value,
  max = 100,
  label,
  ariaLabel,
  valueText,
  compact = false,
  tone = 'accent',
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));

  const fillClass =
    tone === 'gold'
      ? 'bg-gradient-to-r from-accent-500 to-accent-400'
      : tone === 'emerald'
        ? 'bg-gradient-to-r from-accent-sec-500 to-accent-sec-400'
        : 'xp-bar-fill';

  return (
    <div className="w-full">
      {(label || valueText) && (
        <div className="flex items-center justify-between gap-2 mb-1.5 text-xs">
          <span className="font-medium text-ink-300 truncate">{label}</span>
          {valueText && <span className="font-mono text-ink-200 tabular-nums shrink-0">{valueText}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={ariaLabel || label || `Progress (${Math.round(pct)}%)`}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`w-full ${compact ? 'h-1.5' : 'h-2'} bg-ink-950 rounded-sm overflow-hidden border border-white/[0.1]`}
      >
        <div className={`h-full ${fillClass} rounded-sm transition-all duration-500 ease-out`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
