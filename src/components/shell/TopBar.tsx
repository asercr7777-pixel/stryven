import { useEffect, useState } from 'react';
import { CalendarClock, Settings, UserRound } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { NAV_ITEMS, type ViewId } from '../../lib/navigation';
import { getRankByXp } from '../../data/ranks';

interface TopBarProps {
  current: ViewId;
  onNavigate: (view: ViewId) => void;
}

export function TopBar({ current, onNavigate }: TopBarProps) {
  const { state } = useStore();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const date = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: '2-digit',
  }).format(now);

  const time = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);

  const activeLabel = NAV_ITEMS.find((i) => i.id === current)?.label ?? 'Dashboard';
  const rank = getRankByXp(state.xp);
  const remindersEnabled = Object.values(state.notifications).some(Boolean);

  return (
    <header
      aria-label="Workspace header"
      className="hidden lg:flex h-14 items-center justify-between gap-4 border-b border-white/[0.1] bg-ink-950/78 px-6 backdrop-blur-xl sticky top-0 z-30"
    >
      <div className="flex items-center gap-2 text-xs font-mono text-ink-400">
        <span className="font-semibold text-ink-200 tracking-wider">STRYVEN</span>
        <span aria-hidden="true" className="text-ink-600">/</span>
        <span className="text-accent-400 font-semibold">{activeLabel}</span>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-ink-900/75 px-3 min-h-[38px] text-xs font-mono tabular-nums text-ink-300">
          <CalendarClock size={14} className="text-accent-sec-400 shrink-0" />
          <span>{date}</span>
          <span className="text-ink-600" aria-hidden="true">|</span>
          <span className="font-semibold text-ink-100">{time}</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-ink-900/75 px-3 min-h-[38px] text-xs hover:border-accent-500/40 transition"
          aria-label="Open Hunter Profile"
        >
          <UserRound size={14} className="text-accent-400 shrink-0" />
          <span className="font-semibold text-ink-100 max-w-[130px] truncate">{state.username || 'Hunter'}</span>
          <span className="font-mono text-xs tabular-nums" style={{ color: rank.color }}>
            {rank.name}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Open Settings"
          title={remindersEnabled ? 'Settings (Reminders enabled)' : 'Open Settings'}
          className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-ink-900/75 text-ink-300 hover:border-accent-500/40 hover:text-ink-100 transition"
        >
          <Settings size={16} />
          {remindersEnabled && (
            <span aria-hidden="true" className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent-sec-400" />
          )}
        </button>
      </div>
    </header>
  );
}
