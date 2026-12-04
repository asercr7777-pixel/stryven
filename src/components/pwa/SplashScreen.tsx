import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';

export function SplashScreen({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 320;
    let raf = 0;
    let doneTimer: number | undefined;
    const tick = (now: number) => {
      const value = Math.min(100, ((now - start) / duration) * 100);
      setProgress(value);
      if (value < 100) {
        raf = requestAnimationFrame(tick);
      } else {
        setExiting(true);
        doneTimer = window.setTimeout(onComplete, 80);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (doneTimer !== undefined) window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  if (exiting) return null;

  return (
    <div
      onClick={onComplete}
      className="stryven-splash fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-canvas cursor-pointer select-none"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-75"
        style={{ background: 'var(--theme-background-overlay)' }}
      />
      <div className="relative mb-6">
        <div
          className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-accent-400/35 bg-elevated1 shadow-2xl"
          style={{ boxShadow: '0 0 40px rgb(var(--accent-500) / 0.24)' }}
        >
          <Shield size={36} className="text-accent-400" />
        </div>
      </div>
      <h1 className="font-display mb-1.5 text-2xl font-bold tracking-[0.22em] text-ink-100">STRYVEN</h1>
      <p className="mb-8 font-mono text-xs font-semibold uppercase tracking-[0.22em] text-accent-sec-400">
        PERSONAL OPERATING SYSTEM
      </p>
      <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full xp-bar-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-3 font-mono text-xs tracking-wider text-ink-400">Synchronizing system core…</p>
    </div>
  );
}
