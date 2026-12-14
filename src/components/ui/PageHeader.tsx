import type { ReactNode } from 'react';
import { Crosshair } from 'lucide-react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  right?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, right }: PageHeaderProps) {
  return (
    <header className="hunter-page-heading">
      <div className="hunter-page-heading-main">
        <div className="hunter-page-eyebrow"><Crosshair size={13} /><span>{eyebrow}</span><i /> <small>STRYVEN / FIELD {String(title.length).padStart(2, '0')}</small></div>
        <div className="hunter-page-title-row">
          <div className="hunter-page-title-copy">
            <h1 data-page-title>{title}</h1>
            {description && <p data-page-description>{description}</p>}
          </div>
          {right && <div className="hunter-page-actions">{right}</div>}
        </div>
      </div>
      <div className="hunter-page-index" aria-hidden="true"><span>FIELD</span><strong>{String(title.length).padStart(2, '0')}</strong><i /></div>
    </header>
  );
}
