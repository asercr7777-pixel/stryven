import { useEffect, useState } from 'react';
import { CalendarClock, Flame, Settings, UserRound, Zap } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { NAV_ITEMS, type ViewId } from '../../lib/navigation';
import { getRankByXp } from '../../data/ranks';
import { isSupabaseConfigured } from '../../lib/supabase';
import { SyncStatusBadge } from './SyncStatusBadge';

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

  return (
    <header
      aria-label="Workspace header"
      className="stryven-topbar hidden lg:flex h-14 items-center justify-between gap-4 border-b border-white/[0.1] bg-canvas/94 px-8 backdrop-blur-xl sticky top-0 z-30"
    >
      <div className="flex items-center gap-2.5 text-xs font-mono text-ink-400">
        <span className="stryven-topbar-brand">STRYVEN</span>
        <span aria-hidden="true" className="text-ink-600">//</span>
        <span className="stryven-topbar-current">{activeLabel}</span>
      </div>

      <div className="stryven-topbar-right flex items-center divide-x divide-white/[0.1]">
        <div className="flex items-center gap-4 pr-4 text-xs font-mono tabular-nums text-ink-300">
          <span className="flex items-center gap-1.5" title="Today's XP">
            <Zap size={13} className="text-accent-400 shrink-0" />
            <strong className="text-ink-100">{state.dailyXp.toLocaleString()}</strong>
            <span className="text-ink-500">XP today</span>
          </span>
          <span className="flex items-center gap-1.5" title="Current Streak">
            <Flame size={13} className="text-gold-400 shrink-0" />
            <strong className="text-ink-100">{state.streak}d</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 px-4 text-xs font-mono tabular-nums text-ink-300">
          <CalendarClock size={14} className="text-accent-sec-400 shrink-0" />
          <span>{date}</span>
          <span className="text-ink-600" aria-hidden="true">·</span>
          <span className="font-semibold text-ink-100">{time}</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="flex items-center gap-2 px-4 min-h-[44px] text-xs hover:text-ink-100 transition"
          aria-label="Open Hunter Profile"
        >
          <UserRound size={14} className="text-accent-400 shrink-0" />
          <span className="font-semibold text-ink-100 max-w-[130px] truncate">{state.username || 'Hunter'}</span>
          <span className="font-mono text-xs tabular-nums" style={{ color: rank.color }}>
            {rank.name}
          </span>
        </button>

        {isSupabaseConfigured() && (
          <div className="flex items-center px-3">
            <SyncStatusBadge compact />
          </div>
        )}

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Open Settings"
          title="Open Settings"
          className={`flex h-11 w-11 items-center justify-center pl-2 text-ink-300 hover:text-ink-100 transition ${
            current === 'settings' ? 'text-accent-400' : ''
          }`}
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
}
