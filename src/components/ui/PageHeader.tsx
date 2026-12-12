import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, right }: PageHeaderProps) {
  return (
    <header className="stryven-page-header">
      <div className="stryven-page-header-copy">
        <div className="stryven-page-header-meta">
          <span className="stryven-page-header-signal" aria-hidden="true" />
          <p className="eyebrow-label text-accent-400">{eyebrow}</p>
          <span className="stryven-page-header-meta-divider" aria-hidden="true" />
          <span className="stryven-page-header-context">HUNTER WORKSPACE</span>
        </div>
        <div className="stryven-page-header-title-group">
          <h1 data-page-title>{title}</h1>
          {description && <p data-page-description>{description}</p>}
        </div>
      </div>
      {right && <div className="stryven-page-header-actions">{right}</div>}
      <div className="stryven-page-header-watermark" aria-hidden="true">S</div>
    </header>
  );
}
