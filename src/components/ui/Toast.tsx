import { useEffect, useState, useRef } from 'react';
import { AlertTriangle, Award, CheckCircle2, Info, X, Zap } from 'lucide-react';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  type?: 'success' | 'error' | 'info' | 'reward';
  icon?: string;
}

let listeners: ((t: ToastItem) => void)[] = [];
export function toast(t: Omit<ToastItem, 'id'>) {
  const item: ToastItem = { ...t, id: Math.random().toString(36).slice(2) };
  listeners.forEach((l) => l(item));
}

function ToastBadgeIcon({ type, icon }: { type?: ToastItem['type']; icon?: string }) {
  if (type === 'error') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-danger-500/40 bg-danger-500/15 text-danger-400">
        <AlertTriangle size={15} />
      </span>
    );
  }
  if (icon === '🏆' || type === 'reward') {
    const isTrophy = icon === '🏆';
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-accent-400/45 bg-accent-500/18 text-accent-400">
        {isTrophy ? <Award size={15} /> : <Zap size={15} />}
      </span>
    );
  }
  if (type === 'success') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-accent-sec-400/45 bg-accent-sec-500/15 text-accent-sec-400">
        <CheckCircle2 size={15} />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-accent-sec-400/35 bg-accent-sec-500/12 text-accent-sec-400">
      <Info size={15} />
    </span>
  );
}

export function ToastContainer() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timeouts = timeoutsRef.current;
    const listener = (t: ToastItem) => {
      setItems((prev) => [...prev, t].slice(-4));
      const timeoutId = setTimeout(() => {
        setItems((prev) => prev.filter((i) => i.id !== t.id));
        timeouts.delete(timeoutId);
      }, 4000);
      timeouts.add(timeoutId);
    };
    listeners.push(listener);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
      timeouts.forEach((id) => clearTimeout(id));
      timeouts.clear();
    };
  }, []);

  const dismissToast = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  return (
    <div
      aria-live="polite"
      className="fixed right-3 sm:right-5 z-[100001] flex flex-col gap-2 w-[min(22rem,calc(100vw-1.5rem))] pointer-events-none"
      style={{ top: 'max(3.5rem, calc(env(safe-area-inset-top) + 3.5rem))' }}
    >
      {items.map((t) => (
        <div
          key={t.id}
          className={`rounded-lg border backdrop-blur-xl bg-ink-950/95 p-3.5 shadow-2xl flex items-start gap-3 animate-slide-up pointer-events-auto min-w-0 max-h-32 overflow-hidden ${
            t.type === 'reward'
              ? 'border-accent-400/55'
              : t.type === 'error'
                ? 'border-danger-500/45'
                : t.type === 'success'
                  ? 'border-accent-sec-400/50'
                  : 'border-accent-400/40'
          }`}
        >
          <ToastBadgeIcon type={t.type} icon={t.icon} />
          <div className="flex-1 min-w-0 overflow-hidden">
            <p className="font-semibold text-sm text-ink-100 truncate">{t.title}</p>
            {t.message && <p className="text-xs text-ink-400 mt-0.5 leading-4 break-words line-clamp-3">{t.message}</p>}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-400 hover:bg-white/[0.08] hover:text-ink-100 transition"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
