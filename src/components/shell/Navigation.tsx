import { useState } from 'react';
import { LogOut, PanelLeftClose, PanelLeftOpen, Menu, Shield, ChevronRight } from 'lucide-react';
import { playSound } from '../../lib/sound';
import { useAuth } from '../../lib/auth';
import { useStore } from '../../store/useStore';
import { getRankByXp } from '../../data/ranks';
import { levelProgress } from '../../store/defaults';
import { NAV_ITEMS, type ViewId } from '../../lib/navigation';
import { Drawer } from '../ui/Drawer';

export type { ViewId };

const MOBILE_PRIMARY = new Set<ViewId>(['dashboard', 'quests', 'workout', 'study']);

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
  const lvlProg = levelProgress(state.xp);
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

  const primaryNav = NAV_ITEMS.slice(0, 4);
  const secondaryNav = NAV_ITEMS.slice(4);

  const renderNavButton = (item: (typeof NAV_ITEMS)[number]) => {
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
        className={`stryven-nav-link group relative flex w-full items-center gap-3 rounded-xl px-3 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
          collapsed ? 'justify-center px-0' : ''
        } ${
          active
            ? 'bg-accent-500/[0.13] text-ink-100 font-semibold border border-accent-400/25'
            : 'text-ink-400 hover:bg-white/[0.04] hover:text-ink-100 border border-transparent'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] bg-accent-400"
          />
        )}
        <span className={`stryven-nav-icon ${active ? 'is-active' : ''}`}>
          <Icon
            size={17}
            className={`shrink-0 ${active ? 'text-accent-400' : 'text-ink-400 group-hover:text-ink-200'}`}
          />
        </span>
        {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
        {!collapsed && active && <ChevronRight size={14} className="text-accent-400/75 shrink-0" />}
      </button>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Obsidian Rail (>= 1024px) */}
      <aside
        aria-label="STRYVEN primary sidebar"
        className={`stryven-sidebar hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col border-r border-white/[0.1] bg-ink-950/96 backdrop-blur-xl transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[244px]'
        }`}
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-white/[0.1] px-3">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 min-w-0 min-h-[44px] text-left focus-visible:outline-none"
            aria-label="STRYVEN Dashboard"
          >
            <div className="stryven-brand-mark flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-accent-400/40 bg-accent-500/14 text-accent-400">
              <Shield size={16} />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="block font-display text-base font-bold tracking-[0.2em] text-ink-100 whitespace-nowrap leading-none">
                  STRYVEN
                </span>
                <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-ink-500 mt-0.5">
                  Personal OS
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] text-ink-400 hover:bg-white/[0.05] hover:text-ink-100 transition"
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5" aria-label="Main navigation">
          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-500">
                Execution
              </p>
            )}
            {primaryNav.map(renderNavButton)}
          </div>

          <div className="pt-4 border-t border-white/[0.08] space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-500">
                Arena &amp; System
              </p>
            )}
            {secondaryNav.map(renderNavButton)}
          </div>
        </nav>

        <div className="border-t border-white/[0.1] p-3 space-y-2 bg-elevated1/45">
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="w-full text-left px-2.5 py-2 rounded-[4px] border border-white/[0.08] bg-ink-950/60 hover:border-white/[0.18] transition min-h-[44px] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-100 truncate">{state.username || 'Hunter'}</p>
                  <p className="text-xs font-mono tabular-nums text-ink-400 truncate">
                    LVL {state.level} · <span style={{ color: rank.color }}>{rank.name}</span>
                  </p>
                </div>
                <span className="text-base shrink-0" aria-hidden="true" style={{ color: rank.color }}>
                  {rank.emoji}
                </span>
              </div>
              <div className="h-1 w-full bg-white/[0.08] rounded-full overflow-hidden">
                <div
                  className="h-full xp-bar-fill transition-all duration-300"
                  style={{ width: `${Math.max(4, Math.round(lvlProg.pct))}%` }}
                />
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Sign out"
            aria-label="Sign Out"
            className={`flex w-full items-center gap-2.5 rounded-[4px] px-3 min-h-[44px] text-xs font-semibold text-ink-400 hover:bg-danger-500/12 hover:text-danger-400 transition ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut size={16} className="shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar (< 1024px) */}
      <header className="stryven-mobile-header lg:hidden sticky top-0 z-40 flex h-12 items-center justify-between gap-3 border-b border-white/[0.1] bg-canvas/96 px-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2 min-h-[44px] min-w-0 text-left"
          aria-label="STRYVEN Dashboard"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-accent-400/35 bg-accent-500/14 text-accent-400">
            <Shield size={14} />
          </div>
          <span className="font-display text-sm font-bold tracking-[0.16em] text-ink-100">STRYVEN</span>
          <span className="text-ink-600" aria-hidden="true">/</span>
          <span className="truncate text-xs font-medium text-ink-300">{currentItem.label}</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={moreOpen}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] text-ink-200 hover:bg-white/[0.06]"
        >
          <Menu size={19} />
        </button>
      </header>

      {/* Mobile Portal Drawer for All 7 Modules */}
      <Drawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={`Modules · LVL ${state.level} ${rank.name}`}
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
                className={`relative flex items-center gap-3 rounded-[4px] px-3.5 min-h-[46px] text-sm font-medium transition ${
                  active
                    ? 'bg-accent-500/14 text-ink-100 font-semibold'
                    : 'text-ink-300 hover:bg-white/[0.05]'
                }`}
              >
                {active && (
                  <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[2px] bg-accent-400" />
                )}
                <Icon size={18} className={active ? 'text-accent-400' : 'text-ink-400'} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-2 pt-2 border-t border-white/[0.08] flex items-center gap-3 px-3.5 min-h-[46px] text-sm font-semibold text-danger-400 hover:bg-danger-500/10 rounded-[4px]"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </Drawer>

      {/* Mobile Fixed Safe-Area Bottom Tab Bar (< 1024px) */}
      <nav
        aria-label="Mobile primary navigation"
        className="stryven-mobile-tabs lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.1] bg-canvas/98 backdrop-blur-xl px-1 pt-0.5"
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
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[46px] py-1 rounded-[4px] transition ${
                active ? 'text-ink-100' : 'text-ink-400 hover:text-ink-200'
              }`}
            >
              {active && <span aria-hidden="true" className="absolute top-0 inset-x-4 h-[2px] bg-accent-400" />}
              <Icon size={17} strokeWidth={active ? 2.2 : 1.75} className={active ? 'text-accent-400' : undefined} />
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
          className={`flex flex-col items-center justify-center gap-1 min-h-[46px] py-1 rounded-[4px] transition ${
            !MOBILE_PRIMARY.has(current) ? 'text-accent-400' : 'text-ink-400 hover:text-ink-200'
          }`}
        >
          <Menu size={17} />
          <span className="text-xs font-semibold leading-none tracking-tight">More</span>
        </button>
      </nav>
    </>
  );
}
