import { useRef, type ReactNode } from 'react';

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

interface SegmentedTabsProps<T extends string> {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: SegmentedTabsProps<T>) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + (isRtl ? -1 + items.length : 1)) % items.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index + (isRtl ? 1 : -1 + items.length)) % items.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = items.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const target = items[nextIndex];
    onChange(target.id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex max-w-full items-center overflow-x-auto no-scrollbar border-b border-white/[0.1] gap-1 ${className}`}
    >
      {items.map((item, idx) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            className={`relative inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold tracking-wide transition-colors min-h-[44px] whitespace-nowrap shrink-0 ${
              active
                ? 'text-ink-100 bg-white/[0.045]'
                : 'text-ink-400 hover:text-ink-100 hover:bg-white/[0.025]'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-accent-sec-400 via-accent-400 to-accent-500"
              />
            )}
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="font-mono text-xs tabular-nums text-ink-400">{item.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
