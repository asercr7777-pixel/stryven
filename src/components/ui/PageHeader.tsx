import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, right }: PageHeaderProps) {
  return (
    <header className="mb-6 pb-5 border-b border-white/[0.1]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <span className="eyebrow-label block text-accent-sec-400">{eyebrow}</span>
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
