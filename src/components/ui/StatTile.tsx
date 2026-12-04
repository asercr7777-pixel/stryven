import type { ReactNode } from 'react';

interface StatTileProps {
  label: string;
  value: string | number;
  detail?: string;
  icon?: ReactNode;
  accent?: boolean;
  className?: string;
}

export function StatTile({ label, value, detail, icon, accent = false, className = '' }: StatTileProps) {
  return (
    <div
      className={`sv-well p-4 flex flex-col justify-between gap-2 ${
        accent ? 'border-accent-400/30 bg-accent-500/[0.07]' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink-400">{label}</span>
        {icon && <span className="text-accent-400 shrink-0">{icon}</span>}
      </div>
      <div className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 tabular-nums">
        {value}
      </div>
      {detail && <p className="text-xs text-ink-400 leading-snug">{detail}</p>}
    </div>
  );
}
