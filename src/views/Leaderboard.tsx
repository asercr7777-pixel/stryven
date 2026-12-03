import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Info,
  Loader2,
  Medal,
  RefreshCw,
  Shield,
  TrendingUp,
  Trophy,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { getRankByXp } from '../data/ranks';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  buildLocalPreviewEntry,
  findCurrentUserEntry,
  normalizeLeaderboardRows,
  paginateLeaderboard,
  sortLeaderboardEntries,
  type LeaderboardEntry,
  type LeaderboardMode,
  type RawLeaderboardRow,
} from '../lib/leaderboard';
import { getLocalDateKey, getWeekKey } from '../lib/streak';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { UserAvatar } from '../components/ui/UserAvatar';
import { RankBadge } from '../components/ui/RankBadge';
import { toast } from '../components/ui/Toast';
import type { ViewId } from '../lib/navigation';

interface LeaderboardProps {
  onNavigate: (v: ViewId) => void;
}

const PAGE_SIZE = 10;

const MODE_TABS: { id: LeaderboardMode; label: string; shortLabel: string; icon: typeof Trophy }[] = [
  { id: 'global', label: 'Global All-Time', shortLabel: 'All-Time', icon: Trophy },
  { id: 'weekly', label: 'Weekly Rankings', shortLabel: 'Weekly', icon: TrendingUp },
  { id: 'streak', label: 'Streak Leaders', shortLabel: 'Streaks', icon: Flame },
];

export function Leaderboard({ onNavigate }: LeaderboardProps) {
  const { state, syncLeaderboard, updatePrivacy } = useStore();
  const { user } = useAuth();
  const [mode, setMode] = useState<LeaderboardMode>('global');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<RawLeaderboardRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [privacyUpdating, setPrivacyUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);

  const cloudConfigured = isSupabaseConfigured();
  const todayKey = getLocalDateKey();
  const weekKey = getWeekKey(todayKey);
  const showOnLeaderboard = state.privacy?.showOnLeaderboard !== false;

  const fetchLeaderboard = useCallback(async () => {
    if (!cloudConfigured) {
      setRows([]);
      setError(null);
      setSchemaNotice(null);
      return;
    }

    setLoading(true);
    setError(null);
    setSchemaNotice(null);
    try {
      const extendedQuery = await supabase
        .from('leaderboard')
        .select(
          'user_id, device_id, username, avatar, xp, weekly_xp, week_key, level, total_points, streak, best_streak, discipline_score, tasks_completed, rank_id, rank_name, rank_emoji, aura_color, updated_at',
        )
        .limit(200);

      if (!extendedQuery.error) {
        setRows((extendedQuery.data as RawLeaderboardRow[] | null) ?? []);
        return;
      }

      const msg = `${extendedQuery.error.code ?? ''} ${extendedQuery.error.message ?? ''}`;
      if (msg.includes('PGRST204') || msg.includes('42703') || msg.includes('weekly_xp') || msg.includes('best_streak')) {
        const baseQuery = await supabase
          .from('leaderboard')
          .select(
            'user_id, device_id, username, avatar, xp, level, total_points, streak, discipline_score, tasks_completed, rank_id, rank_name, rank_emoji, aura_color, updated_at',
          )
          .limit(200);

        if (!baseQuery.error) {
          setRows((baseQuery.data as RawLeaderboardRow[] | null) ?? []);
          setSchemaNotice('Weekly XP and best-streak columns await database migration; showing all-time and streak records.');
          return;
        }

        const baseMsg = `${baseQuery.error.code ?? ''} ${baseQuery.error.message ?? ''}`;
        if (baseMsg.includes('PGRST204') || baseMsg.includes('42703')) {
          const minimalQuery = await supabase
            .from('leaderboard')
            .select('*')
            .limit(200);
          if (minimalQuery.error) throw minimalQuery.error;
          setRows((minimalQuery.data as RawLeaderboardRow[] | null) ?? []);
          setSchemaNotice('Extended leaderboard columns await database migration; showing core all-time and streak records.');
          return;
        }

        throw baseQuery.error;
      }

      throw extendedQuery.error;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load global rankings.');
    } finally {
      setLoading(false);
    }
  }, [cloudConfigured]);

  useEffect(() => {
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  const handleModeChange = (nextMode: LeaderboardMode) => {
    setMode(nextMode);
    setPage(1);
  };

  const handleSyncRank = async () => {
    if (!cloudConfigured) {
      toast({
        title: 'Offline local mode',
        message: 'Configure Supabase credentials to sync rankings globally.',
        type: 'info',
      });
      return;
    }
    if (!showOnLeaderboard) {
      toast({
        title: 'Leaderboard visibility is OFF',
        message: 'Enable Public Leaderboard Sync to publish your standing.',
        type: 'info',
      });
      return;
    }
    setSyncing(true);
    try {
      const ok = await syncLeaderboard();
      if (!ok) {
        toast({
          title: 'Rank sync incomplete',
          message: 'Verify database connectivity and permissions, then retry.',
          type: 'error',
        });
      } else {
        toast({ title: 'Leaderboard updated', message: 'Your current Hunter standing has been synced.', type: 'success' });
        await fetchLeaderboard();
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleTogglePrivacy = async (nextVisible: boolean) => {
    if (privacyUpdating) return;
    setPrivacyUpdating(true);
    try {
      const ok = await updatePrivacy({ showOnLeaderboard: nextVisible });
      if (!cloudConfigured) {
        toast({
          title: nextVisible ? 'Public leaderboard sync enabled' : 'Hidden from public leaderboard',
          type: 'info',
        });
        return;
      }
      if (!ok) {
        toast({
          title: 'Visibility updated locally',
          message: nextVisible
            ? 'Could not publish your standing to cloud right now.'
            : 'Could not remove your public row cleanly. Retry Sync or Refresh.',
          type: 'error',
        });
        return;
      }
      if (!nextVisible && user?.id) {
        setRows((prev) => prev.filter((row) => row.user_id !== user.id));
      } else if (nextVisible) {
        await fetchLeaderboard();
      }
      toast({
        title: nextVisible ? 'Public leaderboard sync enabled' : 'Hidden from public leaderboard',
        type: 'info',
      });
    } finally {
      setPrivacyUpdating(false);
    }
  };

  const localEntry = useMemo(
    () => buildLocalPreviewEntry(state, user?.id ?? null, todayKey),
    [state, user?.id, todayKey],
  );

  const normalizedEntries = useMemo(() => {
    if (!cloudConfigured) {
      return showOnLeaderboard ? [localEntry] : [];
    }
    return normalizeLeaderboardRows(rows, weekKey, user?.id ?? null);
  }, [cloudConfigured, showOnLeaderboard, localEntry, rows, weekKey, user?.id]);

  const sortedEntries = useMemo(
    () => sortLeaderboardEntries(normalizedEntries, mode),
    [normalizedEntries, mode],
  );

  const paginated = useMemo(
    () => paginateLeaderboard(sortedEntries, page, PAGE_SIZE),
    [sortedEntries, page],
  );

  const currentUserEntry = useMemo(
    () => findCurrentUserEntry(sortedEntries),
    [sortedEntries],
  );

  const podiumEntries = page === 1 ? sortedEntries.slice(0, 3) : [];

  const metricLabel = mode === 'weekly' ? 'Weekly XP' : mode === 'streak' ? 'Current Streak' : 'Total XP';
  const formatPrimaryMetric = (entry: LeaderboardEntry): string => {
    if (mode === 'weekly') return `${entry.weeklyXp.toLocaleString()} XP`;
    if (mode === 'streak') return `${entry.streak}d streak`;
    return `${entry.xp.toLocaleString()} XP`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hunter Rankings"
        title="Leaderboard"
        description="Compare Hunter progression across all-time XP, weekly momentum, and verified daily streaks."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <div className="sv-surface px-3.5 py-2 flex items-center gap-2 text-xs font-mono tabular-nums text-ink-300">
              <Medal size={15} className="text-gold-400 shrink-0" />
              <span>{weekKey}</span>
            </div>
            {cloudConfigured && (
              <>
                <button
                  type="button"
                  onClick={() => void fetchLeaderboard()}
                  disabled={loading}
                  className="btn-ghost !min-h-[40px] px-3 text-xs"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncRank()}
                  disabled={syncing || !showOnLeaderboard}
                  className="btn-primary !min-h-[40px] px-3.5 text-xs"
                >
                  {syncing ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                  <span>Sync My Rank</span>
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Ranking Category Switcher */}
      <nav aria-label="Leaderboard categories" className="grid grid-cols-3 gap-2 sv-surface p-1.5">
        {MODE_TABS.map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleModeChange(item.id)}
              aria-pressed={active}
              className={`flex items-center justify-center sm:justify-start gap-2 rounded-xl px-3 min-h-[44px] text-xs font-bold transition ${
                active ? 'btn-primary !min-h-[44px]' : 'text-ink-400 hover:bg-white/5 hover:text-ink-100'
              }`}
            >
              <Icon size={15} className="shrink-0" />
              <span className="sm:hidden truncate">{item.shortLabel}</span>
              <span className="hidden sm:inline truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Offline Mode / Schema Notices */}
      {!cloudConfigured && (
        <div className="sv-surface p-4 border-gold-500/35 bg-gold-500/5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold-500/30 bg-gold-500/15 text-gold-400">
              <WifiOff size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-100">Offline Local Mode Active</p>
              <p className="text-xs text-ink-300 mt-0.5">
                Multi-user global rankings require Supabase cloud configuration. Your live local Hunter standing is shown below with zero fabricated competitors.
              </p>
            </div>
          </div>
        </div>
      )}

      {schemaNotice && (
        <div className="glass-soft px-4 py-3 flex items-center gap-2.5 text-xs text-gold-400 border-gold-500/30">
          <Info size={15} className="shrink-0" />
          <span>{schemaNotice}</span>
        </div>
      )}

      {/* Current User Standing Card */}
      <section className="sv-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar
              avatar={state.avatar}
              rank={getRankByXp(state.xp)}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="eyebrow-label text-frost-400">Your Standing</span>
                <span
                  className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    showOnLeaderboard
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                      : 'border-white/15 bg-white/5 text-ink-400'
                  }`}
                >
                  {showOnLeaderboard ? 'PUBLIC' : 'HIDDEN'}
                </span>
              </div>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-100 truncate">
                {state.username || 'Hunter'}
              </h2>
              {showOnLeaderboard ? (
                <p className="text-xs text-ink-400 tabular-nums">
                  {currentUserEntry
                    ? `Rank #${currentUserEntry.rankPosition} · ${formatPrimaryMetric(currentUserEntry)} · Level ${currentUserEntry.level}`
                    : cloudConfigured
                      ? `Not yet listed in ${sortedEntries.length} synced Hunters · Click Sync My Rank to publish`
                      : `Local Rank #1 · ${formatPrimaryMetric(localEntry)}`}
                </p>
              ) : (
                <p className="text-xs text-ink-400">
                  Hidden by Privacy Settings — your profile is omitted from public leaderboard rows.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={privacyUpdating}
              onClick={() => void handleTogglePrivacy(!showOnLeaderboard)}
              className="btn-ghost !min-h-[40px] px-3 text-xs"
            >
              {showOnLeaderboard ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{privacyUpdating ? 'Updating…' : showOnLeaderboard ? 'Hide Me' : 'Show Me'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="btn-ghost !min-h-[40px] px-3 text-xs"
            >
              <Shield size={14} />
              <span>Privacy Settings</span>
            </button>
          </div>
        </div>
      </section>

      {/* Loading / Error / Podium + Table */}
      {loading && rows.length === 0 ? (
        <section className="sv-surface p-10 flex flex-col items-center justify-center gap-3 text-ink-400" role="status">
          <Loader2 size={28} className="animate-spin text-ember-400" />
          <p className="text-xs font-mono uppercase tracking-wider">Loading Hunter rankings…</p>
        </section>
      ) : error ? (
        <section className="sv-surface p-6">
          <EmptyState
            icon={<Shield size={20} />}
            title="Could not load rankings"
            description={error}
            action={
              <button type="button" onClick={() => void fetchLeaderboard()} className="btn-primary text-xs">
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            }
          />
        </section>
      ) : sortedEntries.length === 0 ? (
        <section className="sv-surface p-6">
          <EmptyState
            icon={<Trophy size={20} />}
            title={showOnLeaderboard ? 'No synced Hunters yet' : 'Leaderboard hidden by privacy settings'}
            description={
              showOnLeaderboard
                ? 'Sync your progress or complete quests to appear on the board.'
                : 'Enable Public Leaderboard Sync above or in Settings -> Privacy & Security to participate.'
            }
            action={
              !showOnLeaderboard ? (
                <button
                  type="button"
                  disabled={privacyUpdating}
                  onClick={() => void handleTogglePrivacy(true)}
                  className="btn-primary text-xs"
                >
                  <Eye size={14} />
                  <span>{privacyUpdating ? 'Enabling…' : 'Enable Leaderboard Sync'}</span>
                </button>
              ) : (
                <button type="button" onClick={() => onNavigate('quests')} className="btn-primary text-xs">
                  <Zap size={14} />
                  <span>Go to Quests</span>
                </button>
              )
            }
          />
        </section>
      ) : (
        <>
          {/* Top 3 Podium (Page 1) */}
          {podiumEntries.length > 0 && (
            <section aria-label="Top ranked Hunters" className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {podiumEntries.map((entry) => {
                const rank = getRankByXp(entry.xp);
                const place = entry.rankPosition;
                const medalColor =
                  place === 1 ? '#facc15' : place === 2 ? '#cbd5e1' : '#f59e0b';
                return (
                  <article
                    key={entry.id}
                    className={`sv-surface p-4 sm:p-5 flex items-center gap-3.5 relative ${
                      entry.isCurrentUser ? 'border-ember-500/50 bg-ember-500/10' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      <UserAvatar avatar={entry.avatar} rank={rank} size="md" frameColor={medalColor} />
                      <span
                        className="absolute -top-2 -left-2 flex h-6 w-6 items-center justify-center rounded-full border border-ink-950 font-mono text-[11px] font-bold text-ink-950 shadow"
                        style={{ backgroundColor: medalColor }}
                      >
                        {place}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {place === 1 && <Crown size={14} className="text-gold-400 shrink-0" />}
                        <h3 className="font-display text-sm font-bold text-ink-100 truncate">
                          {entry.username}
                          {entry.isCurrentUser ? ' (You)' : ''}
                        </h3>
                      </div>
                      <p className="text-xs font-mono mt-0.5" style={{ color: rank.color }}>
                        {rank.name} · LVL {entry.level}
                      </p>
                      <p className="mt-1.5 font-display text-base font-bold tabular-nums text-ink-100">
                        {formatPrimaryMetric(entry)}
                      </p>
                    </div>
                    <RankBadge rank={rank} size="sm" auraColor={entry.auraColor} />
                  </article>
                );
              })}
            </section>
          )}

          {/* Full Rankings Table + Mobile Cards */}
          <section className="sv-surface p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="eyebrow-label text-ember-400">{metricLabel}</p>
                <h2 className="mt-1 font-display text-lg font-bold text-ink-100">
                  Hunter Standings ({paginated.totalCount})
                </h2>
              </div>
              {paginated.totalPages > 1 && (
                <span className="font-mono text-xs tabular-nums text-ink-400">
                  Page {paginated.page} of {paginated.totalPages}
                </span>
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 font-mono text-[11px] uppercase tracking-wider text-ink-400">
                    <th className="py-2.5 pr-3">Rank</th>
                    <th className="py-2.5 px-3">Hunter</th>
                    <th className="py-2.5 px-3">Tier</th>
                    <th className="py-2.5 px-3 text-right">Level</th>
                    <th className="py-2.5 px-3 text-right">Streak</th>
                    <th className="py-2.5 px-3 text-right">Best</th>
                    <th className="py-2.5 pl-3 text-right">{metricLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {paginated.items.map((entry) => {
                    const rank = getRankByXp(entry.xp);
                    return (
                      <tr
                        key={entry.id}
                        className={entry.isCurrentUser ? 'bg-ember-500/10' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-3 pr-3 font-mono font-bold tabular-nums text-ink-200">
                          #{entry.rankPosition}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar avatar={entry.avatar} rank={rank} size="sm" showRankGlow={false} />
                            <span className="font-semibold text-ink-100 truncate">
                              {entry.username}
                              {entry.isCurrentUser ? ' (You)' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs" style={{ color: rank.color }}>
                          {rank.emoji} {rank.name}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-200">
                          {entry.level}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-200">
                          {entry.streak}d
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-400">
                          {entry.bestStreak}d
                        </td>
                        <td className="py-3 pl-3 text-right font-mono font-bold tabular-nums text-ink-100">
                          {formatPrimaryMetric(entry)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {paginated.items.map((entry) => {
                const rank = getRankByXp(entry.xp);
                return (
                  <article
                    key={entry.id}
                    className={`glass-soft p-3.5 flex items-center gap-3 ${
                      entry.isCurrentUser ? 'border-ember-500/50 bg-ember-500/10' : ''
                    }`}
                  >
                    <span className="font-mono text-xs font-bold tabular-nums text-ink-300 w-7 shrink-0">
                      #{entry.rankPosition}
                    </span>
                    <UserAvatar avatar={entry.avatar} rank={rank} size="sm" showRankGlow={false} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink-100 truncate">
                        {entry.username}
                        {entry.isCurrentUser ? ' (You)' : ''}
                      </p>
                      <p className="text-[11px] font-mono text-ink-400 truncate">
                        <span style={{ color: rank.color }}>{rank.name}</span> · LVL {entry.level} · {entry.streak}d streak
                      </p>
                    </div>
                    <strong className="font-mono text-xs font-bold tabular-nums text-ink-100 shrink-0">
                      {formatPrimaryMetric(entry)}
                    </strong>
                  </article>
                );
              })}
            </div>

            {/* Pagination */}
            {paginated.totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={paginated.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-ghost !min-h-[40px] px-3 text-xs"
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>
                <span className="font-mono text-xs tabular-nums text-ink-300">
                  {paginated.page} / {paginated.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginated.page >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="btn-ghost !min-h-[40px] px-3 text-xs"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {/* Integrity & Privacy Disclosure */}
      <footer className="glass-soft px-4 py-3 flex items-start gap-2.5 text-xs text-ink-400">
        <Info size={15} className="text-frost-400 shrink-0 mt-0.5" />
        <p>
          Rankings sync your self-reported Hunter progression when Public Leaderboard Sync is enabled. Toggling visibility off removes your public row cleanly without affecting local progress.
        </p>
      </footer>
    </div>
  );
}
