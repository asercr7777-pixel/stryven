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
import { getRankTheme } from '../data/rankThemes';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineDb';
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
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { UserAvatar } from '../components/ui/UserAvatar';
import { RankBadge } from '../components/ui/RankBadge';
import { toast } from '../components/ui/Toast';
import type { ViewId } from '../lib/navigation';

interface LeaderboardProps {
  onNavigate: (v: ViewId) => void;
}

const PAGE_SIZE = 10;

export function Leaderboard({ onNavigate }: LeaderboardProps) {
  const { state, syncLeaderboard, updatePrivacy } = useStore();
  const { user, authMode } = useAuth();
  const [mode, setMode] = useState<LeaderboardMode>('global');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<RawLeaderboardRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [privacyUpdating, setPrivacyUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);
  const [offlineSnapshotAt, setOfflineSnapshotAt] = useState<number | null>(null);

  const cloudConfigured = isSupabaseConfigured();
  const isOffline =
    authMode === 'offline-cached' || (typeof navigator !== 'undefined' && navigator.onLine === false);
  const snapshotOwnerKey = user?.id ?? null;
  const todayKey = getLocalDateKey();
  const weekKey = getWeekKey(todayKey);
  const showOnLeaderboard = state.privacy?.showOnLeaderboard !== false;

  const fetchLeaderboard = useCallback(async () => {
    if (!cloudConfigured) {
      setRows([]);
      setError(null);
      setSchemaNotice(null);
      setOfflineSnapshotAt(null);
      return;
    }

    if (isOffline) {
      setLoading(false);
      const cached = await loadOfflineSnapshot<RawLeaderboardRow[]>(snapshotOwnerKey, 'leaderboard');
      if (cached && Array.isArray(cached.data)) {
        setRows(cached.data);
        setOfflineSnapshotAt(cached.syncedAt ?? cached.updatedAt);
        setError(null);
      } else {
        setRows([]);
        setOfflineSnapshotAt(null);
        setError('You are offline and no cached leaderboard snapshot is stored on this device yet.');
      }
      return;
    }

    setLoading(true);
    setError(null);
    setSchemaNotice(null);
    try {
      const extendedQuery = await supabase
        .from('leaderboard')
        .select(
          'user_id, username, avatar, xp, weekly_xp, week_key, level, total_points, streak, best_streak, discipline_score, tasks_completed, rank_id, rank_name, rank_emoji, aura_color, updated_at',
        )
        .limit(200);

      if (!extendedQuery.error) {
        const fetched = (extendedQuery.data as RawLeaderboardRow[] | null) ?? [];
        setRows(fetched);
        setOfflineSnapshotAt(null);
        if (snapshotOwnerKey) {
          void saveOfflineSnapshot(snapshotOwnerKey, 'leaderboard', fetched, Date.now());
        }
        return;
      }

      const msg = `${extendedQuery.error.code ?? ''} ${extendedQuery.error.message ?? ''}`;
      if (msg.includes('PGRST204') || msg.includes('42703') || msg.includes('weekly_xp') || msg.includes('best_streak')) {
        const baseQuery = await supabase
          .from('leaderboard')
          .select(
            'user_id, username, avatar, xp, level, total_points, streak, discipline_score, tasks_completed, rank_id, rank_name, rank_emoji, aura_color, updated_at',
          )
          .limit(200);

        if (!baseQuery.error) {
          const fetched = (baseQuery.data as RawLeaderboardRow[] | null) ?? [];
          setRows(fetched);
          if (snapshotOwnerKey) {
            void saveOfflineSnapshot(snapshotOwnerKey, 'leaderboard', fetched, Date.now());
          }
          setSchemaNotice(
            'Weekly and best-streak fields are temporarily unavailable from the API; showing core standings. Refresh to retry.',
          );
          return;
        }

        const baseMsg = `${baseQuery.error.code ?? ''} ${baseQuery.error.message ?? ''}`;
        if (baseMsg.includes('PGRST204') || baseMsg.includes('42703')) {
          const minimalQuery = await supabase.from('leaderboard').select('*').limit(200);
          if (minimalQuery.error) throw minimalQuery.error;
          const fetched = (minimalQuery.data as RawLeaderboardRow[] | null) ?? [];
          setRows(fetched);
          if (snapshotOwnerKey) {
            void saveOfflineSnapshot(snapshotOwnerKey, 'leaderboard', fetched, Date.now());
          }
          setSchemaNotice('Extended leaderboard fields are temporarily unavailable from the API; showing core standings. Refresh to retry.');
          return;
        }

        throw baseQuery.error;
      }

      throw extendedQuery.error;
    } catch (err) {
      const cached = await loadOfflineSnapshot<RawLeaderboardRow[]>(snapshotOwnerKey, 'leaderboard');
      if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
        setRows(cached.data);
        setOfflineSnapshotAt(cached.syncedAt ?? cached.updatedAt);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Could not load global rankings.');
      }
    } finally {
      setLoading(false);
    }
  }, [cloudConfigured, isOffline, snapshotOwnerKey]);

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

  const paginated = useMemo(() => paginateLeaderboard(sortedEntries, page, PAGE_SIZE), [sortedEntries, page]);
  const currentUserEntry = useMemo(() => findCurrentUserEntry(sortedEntries), [sortedEntries]);
  const podiumEntries = page === 1 ? sortedEntries.slice(0, 3) : [];

  const metricLabel = mode === 'weekly' ? 'Weekly XP' : mode === 'streak' ? 'Current Streak' : 'Total XP';
  const formatPrimaryMetric = (entry: LeaderboardEntry): string => {
    if (mode === 'weekly') return `${entry.weeklyXp.toLocaleString()} XP`;
    if (mode === 'streak') return `${entry.streak}d streak`;
    return `${entry.xp.toLocaleString()} XP`;
  };

  return (
    <div className="stryven-leaderboard ascension-leaderboard space-y-6">
      <PageHeader
        eyebrow="Hunter Standings"
        title="Leaderboard"
        description="Compare Hunter progression across all-time XP, weekly momentum, and verified daily streaks."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <div className="border border-white/[0.12] rounded-[4px] bg-ink-950/80 px-3.5 py-2 flex items-center gap-2 text-xs font-mono tabular-nums text-ink-300">
              <Medal size={15} className="text-accent-400 shrink-0" />
              <span>{weekKey}</span>
            </div>
            {cloudConfigured && (
              <>
                <button
                  type="button"
                  onClick={() => void fetchLeaderboard()}
                  disabled={loading}
                  className="btn-ghost px-3 text-xs"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncRank()}
                  disabled={syncing || !showOnLeaderboard || isOffline}
                  className="btn-primary px-3.5 text-xs"
                >
                  {syncing ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                  <span>{isOffline ? 'Offline' : 'Sync My Rank'}</span>
                </button>
              </>
            )}
          </div>
        }
      />

      <SegmentedTabs
        ariaLabel="Leaderboard categories"
        value={mode}
        onChange={handleModeChange}
        className="w-full"
        items={[
          { id: 'global', label: 'All-Time XP', icon: <Trophy size={15} /> },
          { id: 'weekly', label: 'Weekly Momentum', icon: <TrendingUp size={15} /> },
          { id: 'streak', label: 'Streak Leaders', icon: <Flame size={15} /> },
        ]}
      />

      {offlineSnapshotAt !== null && (
        <div
          role="status"
          className="border border-accent-400/35 rounded-[4px] bg-accent-500/[0.06] p-4 flex items-start gap-3"
        >
          <WifiOff size={18} className="text-accent-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-100">Offline Snapshot — Not Live</p>
            <p className="text-xs text-ink-300 mt-0.5">
              Showing rankings last synchronized on{' '}
              {new Date(offlineSnapshotAt).toLocaleString()}. Reconnect to refresh live standings.
            </p>
          </div>
        </div>
      )}

      {!cloudConfigured && (
        <div className="border border-accent-400/35 rounded-[4px] bg-accent-500/[0.06] p-4 flex items-start gap-3">
          <WifiOff size={18} className="text-accent-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-100">Offline Local Mode Active</p>
            <p className="text-xs text-ink-300 mt-0.5">
              Multi-user global rankings require Supabase cloud configuration. Your live local Hunter standing is shown below with zero fabricated competitors.
            </p>
          </div>
        </div>
      )}

      {schemaNotice && (
        <div className="border border-accent-400/30 rounded-[4px] bg-ink-950/60 px-4 py-3 flex items-center gap-2.5 text-xs text-accent-400">
          <Info size={15} className="shrink-0" />
          <span>{schemaNotice}</span>
        </div>
      )}

      {/* Personal Standing Bar */}
      <section className="sv-panel p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar avatar={state.avatar} rank={getRankByXp(state.xp)} size="md" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow-label text-accent-sec-400">Your Standing</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-xs font-bold ${
                  showOnLeaderboard ? 'text-accent-sec-400' : 'text-ink-400'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    showOnLeaderboard ? 'bg-accent-sec-400' : 'bg-ink-500'
                  }`}
                  aria-hidden="true"
                />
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
            className="btn-ghost px-3 text-xs"
          >
            {showOnLeaderboard ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>{privacyUpdating ? 'Updating…' : showOnLeaderboard ? 'Hide Me' : 'Show Me'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="btn-ghost px-3 text-xs"
          >
            <Shield size={14} />
            <span>Privacy Settings</span>
          </button>
        </div>
      </section>

      {loading && rows.length === 0 ? (
        <section className="sv-panel p-10 flex flex-col items-center justify-center gap-3 text-ink-400" role="status">
          <Loader2 size={28} className="animate-spin text-accent-400" />
          <p className="text-xs font-mono uppercase tracking-wider">Loading Hunter rankings…</p>
        </section>
      ) : error ? (
        <section className="sv-panel p-6">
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
        <section className="sv-panel p-6">
          <EmptyState
            icon={<Trophy size={20} />}
            title={showOnLeaderboard ? 'No synced Hunters yet' : 'Leaderboard hidden by privacy settings'}
            description={
              showOnLeaderboard
                ? 'Sync your progress or complete quests to appear on the board.'
                : 'Enable Public Leaderboard Sync above or in Settings -> Privacy to participate.'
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
          {podiumEntries.length > 0 && (
            <section
              aria-label="Top ranked Hunters"
              className="sv-monolith grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] overflow-hidden"
            >
              {podiumEntries.map((entry) => {
                const rank = getRankByXp(entry.xp);
                const place = entry.rankPosition;
                const medalColor = place === 1 ? '#8C5CFF' : place === 2 ? '#3975E8' : '#A3A9BD';
                const orderClass =
                  podiumEntries.length === 3
                    ? place === 1
                      ? 'md:order-2'
                      : place === 2
                        ? 'md:order-1'
                        : 'md:order-3'
                    : '';
                return (
                  <article
                    key={entry.id}
                    className={`p-5 flex items-center gap-3.5 relative ${orderClass} ${
                      place === 1 ? 'bg-accent-500/[0.09]' : entry.isCurrentUser ? 'bg-accent-sec-500/[0.06]' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      <UserAvatar avatar={entry.avatar} rank={rank} size="md" frameColor={medalColor} />
                      <span
                        className="absolute -top-2 -start-2 flex h-6 w-6 items-center justify-center rounded-sm border border-ink-950 font-mono text-xs font-bold text-ink-950 shadow"
                        style={{ backgroundColor: medalColor }}
                      >
                        {place}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {place === 1 && <Crown size={14} className="text-accent-400 shrink-0" />}
                        <h3 className="font-display text-sm font-bold text-ink-100 truncate">
                          {entry.username}
                          {entry.isCurrentUser ? ' (You)' : ''}
                        </h3>
                      </div>
                      <p className="text-xs font-mono mt-0.5" style={{ color: getRankTheme(rank.id).highlightHex }}>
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

          {/* Standings Ledger Table */}
          <section className="sv-panel overflow-hidden">
            <div className="p-5 sm:px-6 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08]">
              <div>
                <p className="eyebrow-label text-accent-400">{metricLabel}</p>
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

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] font-mono text-xs uppercase tracking-wider text-ink-400 bg-ink-950/50">
                    <th className="py-3 ps-6 pe-3">Rank</th>
                    <th className="py-3 px-3">Hunter</th>
                    <th className="py-3 px-3">Tier</th>
                    <th className="py-3 px-3 text-end">Level</th>
                    <th className="py-3 px-3 text-end">Streak</th>
                    <th className="py-3 px-3 text-end">Best</th>
                    <th className="py-3 ps-3 pe-6 text-end">{metricLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {paginated.items.map((entry) => {
                    const rank = getRankByXp(entry.xp);
                    return (
                      <tr
                        key={entry.id}
                        className={entry.isCurrentUser ? 'bg-accent-500/10' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-3.5 ps-6 pe-3 font-mono font-bold tabular-nums text-ink-200">
                          #{entry.rankPosition}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar avatar={entry.avatar} rank={rank} size="sm" showRankGlow={false} />
                            <span className="font-semibold text-ink-100 truncate">
                              {entry.username}
                              {entry.isCurrentUser ? ' (You)' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs">
                          <span className="inline-flex items-center gap-2" style={{ color: getRankTheme(rank.id).highlightHex }}>
                            <RankBadge rank={rank} size="sm" showRing={false} />
                            <span>{rank.name}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-end font-mono tabular-nums text-ink-200">{entry.level}</td>
                        <td className="py-3.5 px-3 text-end font-mono tabular-nums text-ink-200">{entry.streak}d</td>
                        <td className="py-3.5 px-3 text-end font-mono tabular-nums text-ink-400">
                          {entry.bestStreak}d
                        </td>
                        <td className="py-3.5 ps-3 pe-6 text-end font-mono font-bold tabular-nums text-ink-100">
                          {formatPrimaryMetric(entry)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden divide-y divide-white/[0.08]">
              {paginated.items.map((entry) => {
                const rank = getRankByXp(entry.xp);
                return (
                  <article
                    key={entry.id}
                    className={`px-4 py-3.5 flex items-center gap-3 ${
                      entry.isCurrentUser ? 'bg-accent-500/10' : ''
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
                      <p className="text-xs font-mono text-ink-400 truncate">
                        <span style={{ color: getRankTheme(rank.id).highlightHex }}>{rank.name}</span> · LVL {entry.level} · {entry.streak}d streak
                      </p>
                    </div>
                    <strong className="font-mono text-xs font-bold tabular-nums text-ink-100 shrink-0">
                      {formatPrimaryMetric(entry)}
                    </strong>
                  </article>
                );
              })}
            </div>

            {paginated.totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 p-4 border-t border-white/[0.08]">
                <button
                  type="button"
                  disabled={paginated.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-ghost px-3 text-xs"
                >
                  <ChevronLeft size={14} className="rtl:rotate-180" />
                  <span>Previous</span>
                </button>
                <span className="font-mono text-xs tabular-nums text-ink-300">
                  {paginated.page} / {paginated.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginated.page >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="btn-ghost px-3 text-xs"
                >
                  <span>Next</span>
                  <ChevronRight size={14} className="rtl:rotate-180" />
                </button>
              </div>
            )}
          </section>
        </>
      )}

      <footer className="border-t border-white/[0.08] pt-3.5 flex items-start gap-2.5 text-xs text-ink-400">
        <Info size={15} className="text-accent-sec-400 shrink-0 mt-0.5" />
        <p>
          Rankings sync your self-reported Hunter progression when Public Leaderboard Sync is enabled. Toggling visibility off removes your public row cleanly without affecting local progress.
        </p>
      </footer>
    </div>
  );
}
