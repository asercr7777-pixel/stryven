import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, right }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-5 border-b border-white/[0.1]">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2.5">
          <span className="h-[1px] w-4 bg-accent-400/70" aria-hidden="true" />
          <p className="eyebrow-label text-accent-400">{eyebrow}</p>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.125rem] font-bold tracking-tight text-ink-100 leading-[1.08]">
          {title}
        </h1>
        {description && <p className="text-sm text-ink-300 max-w-2xl leading-relaxed">{description}</p>}
      </div>
      {right && <div className="shrink-0 flex flex-wrap items-center gap-3">{right}</div>}
    </header>
  );
}
