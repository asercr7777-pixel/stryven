interface MetricRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  valueLabel: string;
  subLabel?: string;
}

export function MetricRing({
  percent,
  size = 112,
  strokeWidth = 8,
  valueLabel,
  subLabel,
}: MetricRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--ink-800))"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--accent-500))"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="font-display text-xl font-bold text-ink-100 tabular-nums leading-none">{valueLabel}</span>
        {subLabel && <span className="mt-1 font-mono text-xs text-ink-400 leading-none">{subLabel}</span>}
      </div>
    </div>
  );
}
