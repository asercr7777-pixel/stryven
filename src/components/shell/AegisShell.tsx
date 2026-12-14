import { useState, type ReactNode } from 'react';
import { ArrowUpRight, BookOpen, ChevronRight, Command, Dumbbell, Flame, LayoutDashboard, LogOut, Menu, Medal, Settings, Shield, Target, UserRound, Zap } from 'lucide-react';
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
  { label: 'COMMAND', ids: ['dashboard', 'quests'] },
  { label: 'DEVELOPMENT', ids: ['workout', 'study', 'leaderboard'] },
  { label: 'HUNTER', ids: ['profile', 'settings'] },
];
const NAV_ICONS: Partial<Record<ViewId, typeof LayoutDashboard>> = {
  dashboard: LayoutDashboard, quests: Target, workout: Dumbbell, study: BookOpen,
  leaderboard: Medal, profile: UserRound, settings: Settings,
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

  const renderNav = (mobile = false) => (
    <nav aria-label="Main navigation" className={mobile ? 'hunter-nav hunter-nav-mobile' : 'hunter-nav'}>
      {NAV_GROUPS.map((group, groupIndex) => {
        const items = NAV_ITEMS.filter((item) => group.ids.includes(item.id));
        if (!items.length) return null;
        return (
          <section className="hunter-nav-group" key={group.label} aria-label={group.label}>
            <div className="hunter-nav-heading"><span>{group.label}</span><i>0{groupIndex + 1}</i></div>
            {items.map((item) => {
              const Icon = NAV_ICONS[item.id] ?? item.icon;
              const active = current === item.id;
              return (
                <button key={item.id} type="button" onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined} className={`hunter-nav-item ${active ? 'is-active' : ''}`}>
                  <span className="hunter-nav-icon"><Icon size={17} strokeWidth={1.8} /></span>
                  <span className="hunter-nav-label">{item.label}</span>
                  {active && <ChevronRight size={14} className="hunter-nav-arrow" aria-hidden="true" />}
                </button>
              );
            })}
          </section>
        );
      })}
    </nav>
  );

  return (
    <div className="hunter-shell" data-theme={state.theme} data-rank={rank.id} data-module={current}>
      <aside className="hunter-sidebar" aria-label="STRYVEN workspace sidebar">
        <button type="button" onClick={() => handleNav('dashboard')} className="hunter-brand" aria-label="STRYVEN Dashboard">
          <span className="hunter-brand-symbol"><Shield size={21} strokeWidth={1.8} /><i /></span>
          <span className="hunter-brand-word"><strong>STRYVEN</strong><small>HUNTER PROTOCOL <b>v3</b></small></span>
        </button>

        <div className="hunter-system-state">
          <span className="hunter-state-light" />
          <span>PERSONAL SYSTEM</span>
          <strong>ACTIVE</strong>
        </div>

        {renderNav()}

        <div className="hunter-sidebar-spacer" />
        <button type="button" onClick={() => handleNav('profile')} className="hunter-identity-card">
          <div className="hunter-identity-top"><span>HUNTER IDENTITY</span><ArrowUpRight size={13} /></div>
          <div className="hunter-identity-main">
            <span className="hunter-avatar">{(state.username || 'H').slice(0, 1).toUpperCase()}</span>
            <span className="hunter-identity-name"><strong>{state.username || 'Hunter'}</strong><small style={{ color: rank.color }}>{rank.name}</small></span>
            <span className="hunter-level">LV.{state.level}</span>
          </div>
          <div className="hunter-xp-meta"><span>{state.xp.toLocaleString()} XP</span><span>{nextRank ? `${Math.max(0, nextRank.xpRequired - state.xp).toLocaleString()} TO NEXT` : 'MAX RANK'}</span></div>
          <div className="hunter-xp-track"><i style={{ width: `${Math.max(3, rankProgress)}%` }} /></div>
        </button>
        <button type="button" onClick={() => void handleSignOut()} className="hunter-signout"><LogOut size={15} /> Sign out</button>
        <div className="hunter-sidebar-footer"><Command size={12} /> STRYVEN <span> / </span> BUILT FOR ASCENSION</div>
      </aside>

      <div className="hunter-main">
        <header className="hunter-topbar">
          <div className="hunter-breadcrumb">
            <span>STRYVEN</span><i>/</i><strong>{currentItem.label.toUpperCase()}</strong>
            <small>HUNTER WORKSPACE</small>
          </div>
          <div className="hunter-topbar-right">
            <div className="hunter-quick-stat"><Zap size={14} /><strong>{state.dailyXp.toLocaleString()}</strong><span>XP TODAY</span></div>
            <div className="hunter-quick-stat"><Flame size={14} /><strong>{state.streak}</strong><span>DAY STREAK</span></div>
            <SyncStatusBadge />
            <button type="button" onClick={() => handleNav('profile')} className="hunter-top-avatar" aria-label="Open Hunter Profile">
              {(state.username || 'H').slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>

        <header className="hunter-mobile-header">
          <button type="button" onClick={() => handleNav('dashboard')} className="hunter-mobile-brand" aria-label="STRYVEN Dashboard">
            <span className="hunter-brand-symbol"><Shield size={18} /></span>
            <span><strong>STRYVEN</strong><small>{currentItem.label}</small></span>
          </button>
          <div className="hunter-mobile-actions"><SyncStatusBadge compact /><button type="button" onClick={() => setMoreOpen(true)} aria-label="Open navigation" aria-expanded={moreOpen}><Menu size={19} /></button></div>
        </header>

        <main className="hunter-workspace">
          <div className="hunter-workspace-inner">{children}</div>
        </main>
      </div>

      <Drawer open={moreOpen} onClose={() => setMoreOpen(false)} title={`${state.username || 'Hunter'} · Level ${state.level} ${rank.name}`} placement="bottom">
        <div className="hunter-mobile-drawer">{renderNav(true)}
          <button type="button" onClick={() => void handleSignOut()} className="hunter-signout"><LogOut size={15} /> Sign out</button>
        </div>
      </Drawer>

      <nav aria-label="Mobile primary navigation" className="hunter-mobile-dock">
        {NAV_ITEMS.filter((item) => MOBILE_PRIMARY.has(item.id)).map((item) => {
          const Icon = NAV_ICONS[item.id] ?? item.icon;
          const active = current === item.id;
          return <button key={item.id} type="button" onClick={() => handleNav(item.id)} aria-current={active ? 'page' : undefined} className={`hunter-dock-item ${active ? 'is-active' : ''}`}><Icon size={18} strokeWidth={1.9} /><span>{item.shortLabel}</span></button>;
        })}
        <button type="button" onClick={() => setMoreOpen(true)} className="hunter-dock-item"><Menu size={18} /><span>More</span></button>
      </nav>
    </div>
  );
}
