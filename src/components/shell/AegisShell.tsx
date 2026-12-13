import { useState, type ReactNode } from 'react';
import { Flame, LogOut, Menu, Shield, Zap } from 'lucide-react';
import { NAV_ITEMS, type ViewId } from '../../lib/navigation';
import { useAuth } from '../../lib/auth';
import { useStore } from '../../store/useStore';
import { getRankByXp } from '../../data/ranks';
import { playSound } from '../../lib/sound';
import { Drawer } from '../ui/Drawer';
import { SyncStatusBadge } from './SyncStatusBadge';

interface AegisShellProps {
  current: ViewId;
  onNavigate: (view: ViewId) => void;
  children: ReactNode;
}

const MOBILE_PRIMARY = new Set<ViewId>(['dashboard', 'quests', 'workout', 'study']);

export function AegisShell({ current, onNavigate, children }: AegisShellProps) {
  const { signOut } = useAuth();
  const { state } = useStore();
  const [moreOpen, setMoreOpen] = useState(false);

  const rank = getRankByXp(state.xp);
  const currentItem = NAV_ITEMS.find((i) => i.id === current) ?? NAV_ITEMS[0];

  const handleNav = (view: ViewId) => {
    playSound('click');
    onNavigate(view);
    setMoreOpen(false);
  };

  const handleSignOut = async () => {
    playSound('click');
    setMoreOpen(false);
    await signOut();
  };

  return (
    <div className="relative z-10 min-h-[100dvh] flex flex-col text-ink-100" data-theme={state.theme}>
      {/* Desktop Top OS Command Bar (>= 1024px) */}
      <header
        aria-label="AEGIS workspace header"
        className="hidden lg:block sticky top-0 z-40 border-b border-white/[0.1] bg-canvas/95 backdrop-blur-md"
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 xl:gap-5 px-4 xl:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            aria-label="STRYVEN Dashboard"
            className="flex items-center gap-2 min-h-[44px] whitespace-nowrap shrink-0 text-left hover:opacity-90 transition-opacity"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500/15 border border-accent-400/35 text-accent-400">
              <Shield size={16} />
            </span>
            <span className="font-display text-sm xl:text-base font-bold tracking-[0.16em] text-ink-100">
              STRYVEN
            </span>
          </button>

          {/* Zone 2: Horizontal Module Rail — fits all 7 views unclipped from 1024px+ */}
          <nav aria-label="Main navigation" className="flex items-center gap-0.5 xl:gap-1 shrink-0">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = current === item.id;
              const navLabel = item.id === 'profile' ? 'Profile' : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 min-h-[44px] rounded-lg text-[13px] xl:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-ink-100 bg-white/[0.06] font-semibold'
                      : 'text-ink-400 hover:text-ink-100 hover:bg-white/[0.03]'
                  }`}
                >
                  <Icon size={15} className={active ? 'text-accent-400' : 'text-ink-500'} />
                  <span>{navLabel}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-accent-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Telemetry & Identity Actions */}
          <div className="flex items-center gap-2 xl:gap-2.5 shrink-0">
            <div className="hidden 2xl:flex items-center gap-3 pr-2.5 border-r border-white/[0.1] text-xs font-mono tabular-nums text-ink-300">
              <span className="inline-flex items-center gap-1.5" title="Today's XP">
                <Zap size={13} className="text-accent-400 shrink-0" />
                <strong className="text-ink-100">{state.dailyXp.toLocaleString()}</strong>
                <span className="text-ink-500">XP</span>
              </span>
              <span className="inline-flex items-center gap-1.5" title="Current Streak">
                <Flame size={13} className="text-gold-400 shrink-0" />
                <strong className="text-ink-100">{state.streak}d</strong>
              </span>
            </div>

            <div className="2xl:hidden">
              <SyncStatusBadge compact />
            </div>
            <div className="hidden 2xl:block">
              <SyncStatusBadge />
            </div>

            <button
              type="button"
              onClick={() => handleNav('profile')}
              aria-label="Open Hunter Profile"
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-lg border border-white/[0.1] bg-elevated1/80 hover:border-white/[0.22] text-xs transition-colors whitespace-nowrap shrink-0"
            >
              <span className="font-semibold text-ink-100 max-w-[88px] truncate">
                {state.username || 'Hunter'}
              </span>
              <span aria-hidden="true" className="text-ink-600">·</span>
              <span className="font-mono font-medium tabular-nums" style={{ color: rank.color }}>
                {rank.name}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign Out"
              title="Sign Out"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] text-ink-400 hover:text-danger-400 hover:border-danger-500/35 hover:bg-danger-500/10 transition-colors shrink-0"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Header (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-40 flex h-12 items-center justify-between gap-2 border-b border-white/[0.1] bg-canvas/95 px-3 backdrop-blur-md">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          aria-label="STRYVEN Dashboard"
          className="flex items-center gap-2 min-h-[44px] min-w-0 text-left"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-500/15 border border-accent-400/35 text-accent-400">
            <Shield size={13} />
          </span>
          <span className="font-display text-sm font-bold tracking-[0.14em] text-ink-100">STRYVEN</span>
          <span className="text-ink-600" aria-hidden="true">·</span>
          <span className="truncate text-xs font-medium text-ink-300">{currentItem.label}</span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <SyncStatusBadge compact />
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={moreOpen}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-200 hover:bg-white/[0.06]"
          >
            <Menu size={18} />
          </button>
        </div>
      </header>

      {/* Mobile Drawer for all 7 modules + Sign Out */}
      <Drawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={`${state.username || 'Hunter'} · Level ${state.level} ${rank.name}`}
        placement="bottom"
      >
        <div className="grid grid-cols-1 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = current === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center justify-between gap-3 rounded-lg px-3.5 min-h-[46px] text-sm font-medium transition-colors ${
                  active
                    ? 'bg-accent-500/15 text-ink-100 font-semibold border border-accent-400/30'
                    : 'text-ink-300 hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={18} className={active ? 'text-accent-400' : 'text-ink-400'} />
                  <span>{item.label}</span>
                </span>
                {active && <span className="text-xs font-mono text-accent-400">Active</span>}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-2 pt-2 border-t border-white/[0.08] flex items-center gap-3 px-3.5 min-h-[46px] text-sm font-semibold text-danger-400 hover:bg-danger-500/10 rounded-lg"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </Drawer>

      {/* Workspace Canvas */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-8 pt-6 pb-24 lg:py-8">
        {children}
      </main>

      {/* Mobile Bottom Dock (< 1024px) */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.1] bg-canvas/96 backdrop-blur-md px-1 pt-0.5"
        style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
      >
        {NAV_ITEMS.filter((item) => MOBILE_PRIMARY.has(item.id)).map((item) => {
          const Icon = item.icon;
          const active = current === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[46px] py-1 rounded-lg transition-colors ${
                active ? 'text-ink-100' : 'text-ink-400 hover:text-ink-200'
              }`}
            >
              {active && <span aria-hidden="true" className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-accent-400" />}
              <Icon size={17} strokeWidth={active ? 2.2 : 1.75} className={active ? 'text-accent-400' : undefined} />
              <span className="text-[11px] font-semibold leading-none truncate max-w-full px-1">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More pages"
          aria-expanded={moreOpen}
          className={`flex flex-col items-center justify-center gap-1 min-h-[46px] py-1 rounded-lg transition-colors ${
            !MOBILE_PRIMARY.has(current) ? 'text-accent-400' : 'text-ink-400 hover:text-ink-200'
          }`}
        >
          <Menu size={17} />
          <span className="text-[11px] font-semibold leading-none">More</span>
        </button>
      </nav>
    </div>
  );
}
