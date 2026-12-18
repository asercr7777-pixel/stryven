import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, right }: PageHeaderProps) {
  return (
    <header className="mb-6 pb-5 border-b border-white/[0.09]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400 shadow-[0_0_8px_rgba(140,92,255,0.75)]" aria-hidden="true" />
            <span className="eyebrow-label block text-accent-sec-400">{eyebrow}</span>
          </div>
          <h1
            data-page-title
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink-100 leading-tight text-balance"
          >
            {title}
          </h1>
          {description && (
            <p data-page-description className="text-xs sm:text-sm text-ink-300 max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {right && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{right}</div>}
      </div>
    </header>
  );
}
