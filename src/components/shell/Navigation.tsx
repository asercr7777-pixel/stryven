import { useState } from 'react';
import { LogOut, PanelLeftClose, PanelLeftOpen, Menu, Shield } from 'lucide-react';
import { playSound } from '../../lib/sound';
import { useAuth } from '../../lib/auth';
import { useStore } from '../../store/useStore';
import { getRankByXp } from '../../data/ranks';
import { NAV_ITEMS, type ViewId } from '../../lib/navigation';
import { Drawer } from '../ui/Drawer';

export type { ViewId };

const MOBILE_PRIMARY = new Set<ViewId>(['dashboard', 'quests', 'workout', 'evolution']);

interface NavigationProps {
  current: ViewId;
  onNavigate: (v: ViewId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Navigation({ current, onNavigate, collapsed, onToggleCollapse }: NavigationProps) {
  const { signOut } = useAuth();
  const { state } = useStore();
  const [moreOpen, setMoreOpen] = useState(false);

  const rank = getRankByXp(state.xp);
  const currentItem = NAV_ITEMS.find((i) => i.id === current) ?? NAV_ITEMS[0];

  const handleNav = (v: ViewId) => {
    playSound('click');
    onNavigate(v);
    setMoreOpen(false);
  };

  const handleSignOut = async () => {
    playSound('click');
    setMoreOpen(false);
    await signOut();
  };

  return (
    <>
      {/* Desktop Collapsible Left Sidebar (>= 1024px) */}
      <aside
        aria-label="STRYVEN primary sidebar"
        className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col border-r border-white/[0.1] bg-ink-950/94 backdrop-blur-xl transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/[0.1] px-3.5">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 min-w-0 min-h-[44px] text-left focus-visible:outline-none"
            aria-label="STRYVEN Dashboard"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent-500/40 bg-accent-500/15 text-accent-400">
              <Shield size={18} />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold tracking-[0.14em] text-ink-100 leading-none">
                  STRYVEN
                </span>
                <span className="mt-1 block font-mono text-xs uppercase tracking-[0.14em] text-ink-400 leading-none">
                  Obsidian OS
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = current === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                className={`group relative flex w-full items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-medium transition-colors ${
                  collapsed ? 'justify-center px-0' : ''
                } ${
                  active
                    ? 'bg-accent-500/15 text-ink-100 font-semibold border border-accent-500/35'
                    : 'text-ink-400 hover:bg-white/[0.04] hover:text-ink-100 border border-transparent'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-accent-400"
                  />
                )}
                <Icon
                  size={18}
                  className={`shrink-0 ${active ? 'text-accent-400' : 'text-ink-400 group-hover:text-ink-200'}`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.1] p-3 space-y-2.5">
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="w-full text-left sv-well px-3 py-2.5 flex items-center justify-between gap-2 hover:border-accent-400/35 transition min-h-[44px]"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-100 truncate">{state.username || 'Hunter'}</p>
                <p className="text-xs font-mono tabular-nums text-ink-400 truncate">
                  LVL {state.level} · <span style={{ color: rank.color }}>{rank.name}</span>
                </p>
              </div>
              <span className="text-base shrink-0" aria-hidden="true" style={{ color: rank.color }}>
                {rank.emoji}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign out"
            aria-label="Sign Out"
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 min-h-[44px] text-xs font-semibold text-ink-400 hover:bg-danger-500/12 hover:text-danger-400 border border-transparent hover:border-danger-500/25 transition ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut size={16} className="shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-white/[0.1] bg-ink-950/94 px-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2 min-h-[44px] min-w-0 text-left"
          aria-label="STRYVEN Dashboard"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent-500/40 bg-accent-500/15 text-accent-400">
            <Shield size={15} />
          </div>
          <span className="font-display text-sm font-bold tracking-[0.12em] text-ink-100">STRYVEN</span>
          <span className="text-ink-600" aria-hidden="true">/</span>
          <span className="truncate text-xs font-medium text-ink-300">{currentItem.label}</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={moreOpen}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-200 hover:bg-white/[0.06]"
        >
          <Menu size={20} />
        </button>
      </header>

      {/* Mobile Portal Drawer for All 8 Modules */}
      <Drawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={`Modules · LVL ${state.level} ${rank.name}`}
        placement="bottom"
      >
        <div className="grid grid-cols-1 gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = current === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-3.5 min-h-[46px] text-sm font-medium transition ${
                  active
                    ? 'bg-accent-500/20 text-ink-100 font-semibold border border-accent-500/35'
                    : 'bg-white/[0.02] text-ink-300 hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Icon size={18} className={active ? 'text-accent-400' : 'text-ink-400'} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-2 flex items-center gap-3 rounded-xl px-3.5 min-h-[46px] text-sm font-semibold text-danger-400 bg-danger-500/10 border border-danger-500/25"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </Drawer>

      {/* Mobile Fixed Safe-Area Bottom Tab Bar (< 1024px) */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.1] bg-ink-950/96 backdrop-blur-xl px-1 pt-1"
        style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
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
              className={`flex flex-col items-center justify-center gap-1 min-h-[48px] py-1 rounded-xl transition ${
                active ? 'text-accent-400' : 'text-ink-400 hover:text-ink-200'
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              <span className="text-xs font-semibold leading-none tracking-tight truncate max-w-full px-1">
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
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] py-1 rounded-xl transition ${
            !MOBILE_PRIMARY.has(current) ? 'text-accent-400' : 'text-ink-400 hover:text-ink-200'
          }`}
        >
          <Menu size={18} />
          <span className="text-xs font-semibold leading-none tracking-tight">More</span>
        </button>
      </nav>
    </>
  );
}
