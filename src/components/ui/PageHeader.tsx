import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, right }: PageHeaderProps) {
  return (
    <header className="stryven-page-header flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 space-y-3">
        <div className="flex items-center gap-3">
          <span className="h-px w-8 bg-accent-400" aria-hidden="true" />
          <p className="eyebrow-label text-accent-400">{eyebrow}</p>
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink-100 leading-[1.02]">{title}</h1>
          {description && <p data-page-description className="text-sm text-ink-300 max-w-2xl leading-relaxed">{description}</p>}
        </div>
      </div>
      {right && <div className="shrink-0 flex flex-wrap items-center gap-3">{right}</div>}
    </header>
  );
}
