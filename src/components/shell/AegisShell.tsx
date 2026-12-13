import { useState, type ReactNode } from 'react';
import { ArrowUpRight, BookOpen, Flame, LayoutDashboard, LogOut, Menu, Medal, Shield, Sparkles, Target, UserRound, Zap, Dumbbell, Settings } from 'lucide-react';
import { NAV_ITEMS, type ViewId } from '../../lib/navigation';
import { useAuth } from '../../lib/auth';
import { useStore } from '../../store/useStore';
import { getRankByXp, getNextRank } from '../../data/ranks';
import { playSound } from '../../lib/sound';
import { Drawer } from '../ui/Drawer';
import { SyncStatusBadge } from './SyncStatusBadge';

interface AegisShellProps {
  current: ViewId;
  onNavigate: (view: ViewId) => void;
  children: ReactNode;
}

const MOBILE_PRIMARY = new Set<ViewId>(['dashboard', 'quests', 'workout', 'study']);
const NAV_GROUPS: { label: string; ids: ViewId[] }[] = [
  { label: 'EXECUTION', ids: ['dashboard', 'quests'] },
  { label: 'PERFORMANCE', ids: ['workout', 'study', 'leaderboard'] },
  { label: 'IDENTITY', ids: ['profile', 'settings'] },
];
const NAV_ICONS: Partial<Record<ViewId, typeof LayoutDashboard>> = {
  dashboard: LayoutDashboard,
  quests: Target,
  workout: Dumbbell,
  study: BookOpen,
  leaderboard: Medal,
  profile: UserRound,
  settings: Settings,
};

export function AegisShell({ current, onNavigate, children }: AegisShellProps) {
  const { signOut } = useAuth();
  const { state } = useStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const rank = getRankByXp(state.xp);
  const nextRank = getNextRank(state.xp);
  const rankProgress = nextRank
    ? Math.max(0, Math.min(100, ((state.xp - rank.xpRequired) / Math.max(1, nextRank.xpRequired - rank.xpRequired)) * 100))
    : 100;
  const currentItem = NAV_ITEMS.find((item) => item.id === current) ?? NAV_ITEMS[0];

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

  const renderNav = (compact = false) => (
    <nav aria-label="Main navigation" className={compact ? 'sv-sidebar-nav sv-sidebar-nav-compact ascension-nav' : 'sv-sidebar-nav ascension-nav'}>
      {NAV_GROUPS.map((group) => {
        const items = NAV_ITEMS.filter((item) => group.ids.includes(item.id));
        if (!items.length) return null;
        return (
          <section className="ascension-nav-group" key={group.label} aria-label={group.label}>
            <p className="sv-sidebar-label">{group.label}</p>
            {items.map((item) => {
              const Icon = NAV_ICONS[item.id] ?? item.icon;
              const active = current === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`sv-nav-item ${active ? 'is-active' : ''}`}
                >
                  <span className="sv-nav-icon"><Icon size={18} strokeWidth={active ? 2.2 : 1.8} /></span>
                  <span className="sv-nav-copy">
                    <span>{item.label}</span>
                    {active && <span className="sv-nav-current">ACTIVE QUESTLINE</span>}
                  </span>
                  {active && <span className="sv-nav-indicator" aria-hidden="true" />}
                </button>
              );
            })}
          </section>
        );
      })}
    </nav>
  );

  return (
    <div className="sv-app-shell ascension-shell relative z-10 min-h-[100dvh] text-ink-100" data-theme={state.theme} data-module={current}>
      <aside className="sv-sidebar hidden lg:flex" aria-label="STRYVEN workspace sidebar">
        <button type="button" onClick={() => handleNav('dashboard')} className="sv-brand-lockup ascension-brand" aria-label="STRYVEN Dashboard">
          <span className="sv-brand-mark"><Shield size={21} strokeWidth={1.7} /></span>
          <span className="sv-brand-type">
            <strong>STRYVEN</strong>
            <small>HUNTER PROGRESSION SYSTEM</small>
          </span>
        </button>

        <div className="ascension-sidebar-status">
          <span className="ascension-online-dot" />
          <span>HUNTER NETWORK</span>
          <strong>ONLINE</strong>
        </div>

        <div className="sv-sidebar-divider" />
        {renderNav()}

        <div className="sv-sidebar-spacer" />
        <button type="button" onClick={() => handleNav('profile')} className="sv-rank-card ascension-hunter-card">
          <span className="sv-rank-card-top"><Sparkles size={13} /> HUNTER DOSSIER <ArrowUpRight size={13} /></span>
          <span className="sv-rank-card-identity">
            <span className="sv-rank-avatar">{(state.username || 'H').slice(0, 1).toUpperCase()}</span>
            <span className="sv-rank-name"><strong>{state.username || 'Hunter'}</strong><small style={{ color: rank.color }}>{rank.name}</small></span>
          </span>
          <span className="sv-rank-xp-line"><span>{state.xp.toLocaleString()} TOTAL XP</span><span>LVL {state.level}</span></span>
          <span className="sv-rank-track"><i style={{ width: `${Math.max(3, rankProgress)}%` }} /></span>
          <span className="ascension-next-rank">{nextRank ? `${Math.max(0, nextRank.xpRequired - state.xp).toLocaleString()} XP TO ${nextRank.name}` : 'MAXIMUM RANK ACHIEVED'}</span>
        </button>
        <button type="button" onClick={() => void handleSignOut()} className="sv-sidebar-signout">
          <LogOut size={16} /> Sign out
        </button>
        <div className="sv-sidebar-foot">STRYVEN <span>•</span> NIGHTFALL / 01</div>
      </aside>

      <div className="sv-shell-main">
        <header className="sv-topbar ascension-topbar hidden lg:flex">
          <div className="sv-topbar-context">
            <span className="sv-topbar-kicker">HUNTER INTERFACE <span className="ascension-breadcrumb-slash">/</span> {currentItem.id.toString().toUpperCase()}</span>
            <strong>{currentItem.label}</strong>
          </div>
          <div className="sv-topbar-actions">
            <span className="sv-topbar-stat"><Zap size={14} /> {state.dailyXp.toLocaleString()} <small>XP TODAY</small></span>
            <span className="sv-topbar-stat"><Flame size={14} /> {state.streak} <small>DAY STREAK</small></span>
            <SyncStatusBadge />
            <button type="button" onClick={() => handleNav('profile')} className="sv-topbar-avatar" aria-label="Open Hunter Profile">
              {(state.username || 'H').slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>

        <header className="sv-mobile-header ascension-mobile-header lg:hidden">
          <button type="button" onClick={() => handleNav('dashboard')} className="sv-mobile-brand" aria-label="STRYVEN Dashboard">
            <span className="sv-brand-mark"><Shield size={17} /></span>
            <span className="ascension-mobile-brand-copy"><strong>STRYVEN</strong><small>{currentItem.label}</small></span>
          </button>
          <div className="flex items-center gap-2">
            <SyncStatusBadge compact />
            <button type="button" onClick={() => setMoreOpen(true)} aria-label="Open navigation" aria-expanded={moreOpen} className="sv-mobile-menu"><Menu size={19} /></button>
          </div>
        </header>

        <main className="sv-workspace-canvas">
          <div className="sv-workspace-content ascension-workspace">{children}</div>
        </main>
      </div>

      <Drawer open={moreOpen} onClose={() => setMoreOpen(false)} title={`${state.username || 'Hunter'} · Level ${state.level} ${rank.name}`} placement="bottom">
        <div className="sv-mobile-drawer-content">
          {renderNav(true)}
          <button type="button" onClick={() => void handleSignOut()} className="sv-sidebar-signout sv-mobile-signout">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </Drawer>

      <nav aria-label="Mobile primary navigation" className="sv-mobile-dock ascension-mobile-dock lg:hidden">
        {NAV_ITEMS.filter((item) => MOBILE_PRIMARY.has(item.id)).map((item) => {
          const Icon = NAV_ICONS[item.id] ?? item.icon;
          const active = current === item.id;
          return (
            <button key={item.id} type="button" onClick={() => handleNav(item.id)} aria-current={active ? 'page' : undefined} className={`sv-dock-item ${active ? 'is-active' : ''}`}>
              <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setMoreOpen(true)} className="sv-dock-item" aria-label="More pages">
          <Menu size={18} /><span>More</span>
        </button>
      </nav>
    </div>
  );
}
