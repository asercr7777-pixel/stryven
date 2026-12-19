import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Crown,
  Dices,
  Dumbbell,
  Flame,
  Key,
  Lock,
  Pencil,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { useStudy } from '../hooks/useStudy';
import { RANKS, getRankByXp, getNextRank } from '../data/ranks';
import { getRankTheme } from '../data/rankThemes';
import { AURAS, BADGES, FRAMES, SHIELDS, TITLES, WEAPONS } from '../data/collections';
import {
  calculateAverageDiscipline,
  countFullClearDays,
  countTotalCompletedQuests,
  formatStreakDays,
  sanitizeCssHexColor,
} from '../lib/progression';
import { buildRankRewardRoadmap } from '../lib/rankRewards';
import { formatStudyDuration } from '../lib/study';
import { formatDuration } from '../lib/format';
import { XpBar } from '../components/ui/XpBar';
import { UserAvatar } from '../components/ui/UserAvatar';
import { RankBadge } from '../components/ui/RankBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { EmptyState } from '../components/ui/EmptyState';
import { uploadBackground } from '../lib/backgroundUpload';
import { isSupabaseConfigured } from '../lib/supabase';
import { toast } from '../components/ui/Toast';
import { PersonalCodeProfileSection } from '../components/rules/PersonalCodeProfileSection';

const EMBLEMS = ['🐺', '😈', '👑', '🔥', '⚡', '🌑', '🗡️', '🛡️', '⚔️', '🐉', '👻', '🦅', '🦁', '🐍', '🦊', '🐲'];
const NAME_COLORS = ['#E5E7F2', '#8C5CFF', '#7545D9', '#3975E8', '#5E7CE8', '#A78BFA', '#6F66CC', '#A3A9BD'];
const BANNER_PRESETS = ['#0D1222', '#11182B', '#151D35', '#192341', '#1A2340', '#273252', '#39306E', '#2856B8'];

type RoadmapFilter = 'all' | 'claimable' | 'claimed';

interface ProfileProps {
  onOpenRules?: () => void;
}

export function Profile({ onOpenRules }: ProfileProps) {
  const { state, updateProfile, equipItem, unequipItem, claimRankReward, claimAllRankRewards } = useStore();
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [codenameDraft, setCodenameDraft] = useState(state.username);
  const [savingCodename, setSavingCodename] = useState(false);
  const [roadmapFilter, setRoadmapFilter] = useState<RoadmapFilter>('all');
  const [claimingRankIds, setClaimingRankIds] = useState<string[]>([]);
  const [claimingAll, setClaimingAll] = useState(false);

  const rank = getRankByXp(state.xp);
  const rankTheme = getRankTheme(rank.id);
  const nextRank = getNextRank(state.xp);
  const safeBannerColor = sanitizeCssHexColor(state.bannerColor, '#0D1222');
  const safeNameColor = state.nameColor ? sanitizeCssHexColor(state.nameColor, '') || undefined : undefined;
  const completedQuests = countTotalCompletedQuests(state);
  const fullClearDays = countFullClearDays(state);
  const disciplineAverage = calculateAverageDiscipline(state);

  // Reuse the Study domain hook so the dossier reads the same cloud-merged
  // subjects, goals, sessions, and analytics as the Study workspace.
  const { analytics: studyAnalytics, goals: studyGoals } = useStudy();

  const equippedTitle = TITLES.find((item) => item.id === state.equipped.title);
  const equippedAura = AURAS.find((item) => item.id === state.equipped.aura);
  const equippedFrame = FRAMES.find((item) => item.id === state.equipped.frame);
  const equippedWeapon = WEAPONS.find((item) => item.id === state.equipped.weapon);
  const equippedShield = SHIELDS.find((item) => item.id === state.equipped.shield);

  const unlockedTitles = useMemo(
    () =>
      state.inventory
        .filter((i) => i.type === 'title')
        .map((i) => TITLES.find((t) => t.id === i.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [state.inventory],
  );
  const unlockedFrames = useMemo(
    () =>
      state.inventory
        .filter((i) => i.type === 'frame')
        .map((i) => FRAMES.find((f) => f.id === i.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [state.inventory],
  );
  const unlockedAuras = useMemo(
    () =>
      state.inventory
        .filter((i) => i.type === 'aura')
        .map((i) => AURAS.find((a) => a.id === i.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [state.inventory],
  );
  const unlockedWeapons = useMemo(
    () =>
      state.inventory
        .filter((i) => i.type === 'weapon')
        .map((i) => WEAPONS.find((w) => w.id === i.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [state.inventory],
  );
  const unlockedShields = useMemo(
    () =>
      state.inventory
        .filter((i) => i.type === 'shield')
        .map((i) => SHIELDS.find((s) => s.id === i.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [state.inventory],
  );

  const roadmapRows = useMemo(
    () => buildRankRewardRoadmap(state.xp, state.rankRewardsClaimed),
    [state.xp, state.rankRewardsClaimed],
  );
  const claimableRows = useMemo(
    () => roadmapRows.filter((row) => row.status === 'claimable'),
    [roadmapRows],
  );
  const claimedCount = useMemo(
    () => roadmapRows.filter((row) => row.status === 'claimed').length,
    [roadmapRows],
  );
  const visibleRoadmap = useMemo(
    () =>
      roadmapRows.filter((row) =>
        roadmapFilter === 'all'
          ? true
          : roadmapFilter === 'claimable'
            ? row.status === 'claimable'
            : row.status === 'claimed',
      ),
    [roadmapRows, roadmapFilter],
  );

  const recentRecord = useMemo(
    () => [...state.history].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    [state.history],
  );

  const handleSaveCodename = async () => {
    if (savingCodename) return;
    const clean = codenameDraft.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (clean.length < 3) {
      toast({ title: 'Codename too short', message: 'Use at least 3 characters.', type: 'error' });
      return;
    }
    if (clean === state.username) {
      setEditingIdentity(false);
      return;
    }
    setSavingCodename(true);
    try {
      const ok = await updateProfile({ username: clean });
      if (ok) {
        setEditingIdentity(false);
        toast({ title: 'Codename updated', message: `Active Hunter codename: ${clean}`, type: 'success' });
      }
    } finally {
      setSavingCodename(false);
    }
  };

  const handleClaimAll = async () => {
    if (claimingAll || claimingRankIds.length > 0) return;
    setClaimingAll(true);
    try {
      const claimed = await claimAllRankRewards();
      if (claimed.length === 0) return;
      toast({
        title: `Claimed ${claimed.length} Rank ${claimed.length === 1 ? 'Reward' : 'Rewards'}`,
        message: 'Server-verified rewards are now available in your Profile Loadout.',
        type: 'reward',
      });
    } finally {
      setClaimingAll(false);
    }
  };

  const handleClaimRank = async (rankId: string, rankName: string) => {
    if (claimingAll || claimingRankIds.includes(rankId)) return;
    setClaimingRankIds((current) => [...current, rankId]);
    try {
      const claimed = await claimRankReward(rankId);
      if (claimed) {
        toast({
          title: `${rankName} rewards claimed`,
          message: isSupabaseConfigured()
            ? 'The server verified the unlock and added it to your Profile Loadout.'
            : 'Added to your local Profile Loadout.',
          type: 'reward',
        });
      }
    } finally {
      setClaimingRankIds((current) => current.filter((id) => id !== rankId));
    }
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      toast({ title: 'Invalid profile image', message: 'Use JPG, PNG, WebP or GIF up to 2MB.', type: 'error' });
      event.target.value = '';
      return;
    }
    setUploading(true);
    try {
      if (user && isSupabaseConfigured()) {
        const result = await uploadBackground(user.id, file, 'image');
        if (result.error || !result.url) throw new Error(result.error || 'Upload failed');
        updateProfile({ avatar: result.url });
      } else {
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        updateProfile({ avatar: url });
      }
      toast({ title: 'Portrait updated', type: 'success' });
    } catch (error) {
      toast({
        title: 'Upload failed',
        message: error instanceof Error ? error.message : 'Please try again.',
        type: 'error',
      });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  return (
    <div className="stryven-profile ascension-profile space-y-6">
      <PageHeader
        eyebrow="Hunter Dossier"
        title="Hunter Profile"
        description="Identity dossier, rank reward roadmap across all 20 tiers, study & training stats, and equipped loadout."
        right={
          <div className="border border-white/[0.12] rounded-md bg-ink-950/80 px-3.5 py-2 flex items-center gap-2.5 text-xs font-mono">
            <RankBadge rank={rank} size="sm" showRing={false} />
            <strong style={{ color: rankTheme.highlightHex }}>{rank.name}</strong>
          </div>
        }
      />

      {/* 1. Identity Hero Monolith */}
      <section className="sv-monolith overflow-hidden">
        <div
          className="h-28 w-full border-b border-white/[0.1] relative"
          style={{
            background: `radial-gradient(60% 110% at 85% 20%, rgba(140, 92, 255, 0.24), transparent 70%), linear-gradient(125deg, ${safeBannerColor}dd, rgb(var(--bg-canvas)))`,
          }}
        />
        <div className="p-6 sm:p-8 -mt-12 sm:-mt-14 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="relative">
                <UserAvatar avatar={state.avatar} rank={rank} size="xl" frameColor={equippedFrame?.color} />
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={uploading}
                  aria-label="Upload profile image"
                  title="Upload custom portrait"
                  className="absolute -bottom-2 -end-2 flex h-11 w-11 items-center justify-center rounded-[4px] border border-white/20 bg-elevated1 text-ink-100 shadow-lg hover:border-accent-400 transition"
                >
                  <Upload size={15} />
                </button>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleUpload}
                  hidden
                />
              </div>

              <div className="pb-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold truncate" style={{ color: safeNameColor }}>
                    {state.username || 'Hunter'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setCodenameDraft(state.username);
                      setEditingIdentity((v) => !v);
                    }}
                    aria-label="Edit Hunter identity"
                    className="btn-ghost px-3 text-xs"
                  >
                    <Pencil size={13} />
                    <span>{editingIdentity ? 'Done' : 'Edit Identity'}</span>
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-300">
                  <Crown size={14} className="text-accent-400" />
                  <span>{equippedTitle?.name || 'No title equipped'}</span>
                  {equippedWeapon && (
                    <>
                      <span className="text-ink-500">·</span>
                      <span className="text-accent-400">{equippedWeapon.name}</span>
                    </>
                  )}
                  {equippedShield && (
                    <>
                      <span className="text-ink-500">·</span>
                      <span className="text-accent-sec-400">{equippedShield.name}</span>
                    </>
                  )}
                  <span className="text-ink-500">·</span>
                  <span className="text-ink-400">{user?.email || 'Local profile'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <RankBadge rank={rank} size="md" auraColor={equippedAura?.color} />
              <div className="text-end">
                <span className="eyebrow-label block">Level</span>
                <strong className="font-display text-2xl font-bold tabular-nums text-ink-100">{state.level}</strong>
              </div>
            </div>
          </div>

          {editingIdentity && (
            <div className="border-y border-white/[0.1] py-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <label htmlFor="inline-profile-codename" className="sr-only">
                  Codename
                </label>
                <input
                  id="inline-profile-codename"
                  value={codenameDraft}
                  onChange={(e) => setCodenameDraft(e.target.value)}
                  maxLength={20}
                  placeholder="Hunter codename (3-20 chars)"
                  className="input flex-1 min-w-[200px] max-w-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveCodename()}
                  disabled={savingCodename}
                  aria-busy={savingCodename}
                  className="btn-primary text-xs"
                >
                  <Check size={14} />
                  <span>{savingCodename ? 'Saving…' : 'Save Codename'}</span>
                </button>
                <button type="button" onClick={() => setEditingIdentity(false)} className="btn-ghost text-xs">
                  <X size={14} />
                  <span>Close</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <span className="eyebrow-label block text-ink-300">Hunter Emblem</span>
                  <div className="grid grid-cols-8 gap-1.5">
                    {EMBLEMS.map((emblem) => (
                      <button
                        key={emblem}
                        type="button"
                        aria-label={`Select emblem ${emblem}`}
                        onClick={() => updateProfile({ avatar: emblem })}
                        className={`flex h-11 items-center justify-center rounded-[4px] text-lg border transition ${
                          state.avatar === emblem
                            ? 'border-accent-400 bg-accent-500/20'
                            : 'border-white/[0.1] bg-ink-950/60 hover:border-white/30'
                        }`}
                      >
                        {emblem}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="eyebrow-label block text-ink-300">Name Highlight Color</span>
                  <div className="flex flex-wrap gap-2">
                    {NAME_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Set name color ${color}`}
                        onClick={() => updateProfile({ nameColor: color })}
                        style={{ background: color }}
                        className={`h-11 w-11 rounded-[4px] border-2 transition ${
                          state.nameColor === color ? 'border-white scale-105' : 'border-transparent hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <XpBar xp={state.xp} />
            <div className="flex flex-wrap justify-between gap-2 text-xs text-ink-400 font-mono tabular-nums">
              <span>{state.xp.toLocaleString()} total XP</span>
              <span>
                {nextRank
                  ? `${Math.max(0, nextRank.xpRequired - state.xp).toLocaleString()} XP to ${nextRank.name}`
                  : 'Maximum rank reached'}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-white/[0.08] border-t border-white/[0.08] bg-ink-950/60">
          <ProfileStatCell accent icon={<Zap size={16} />} label="Total XP" value={state.xp.toLocaleString()} detail={`Level ${state.level}`} />
          <ProfileStatCell
            icon={<Target size={16} />}
            label="Quests Completed"
            value={String(completedQuests)}
            detail={`${fullClearDays} full-clear days`}
          />
          <ProfileStatCell
            icon={<BookOpen size={16} />}
            label="Study Focus"
            value={`${studyAnalytics.totalHours}h`}
            detail={`${studyAnalytics.totalSessions} blocks · ${studyAnalytics.studyStreak}d streak`}
          />
          <ProfileStatCell
            icon={<Dumbbell size={16} />}
            label="Training & Streak"
            value={formatStreakDays(state.streak)}
            detail={`${state.workoutSessions.length} workouts · Best ${formatStreakDays(state.bestStreak)}`}
          />
        </div>
      </section>

      {/* 2. Repaired 20-Rank Reward Roadmap & Claim Engine */}
      <section className="sv-panel overflow-hidden" aria-label="Rank reward progression roadmap">
        <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-accent-400">Rank Progression Vault · {claimedCount}/{RANKS.length} Claimed</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Rank Rewards Roadmap</h2>
            <p className="text-xs text-ink-400 mt-0.5">
              Unlock Auras, Weapons, Shields, and Titles across every Hunter tier from E-Rank to System Overlord.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {claimableRows.length > 0 && (
              <button
                type="button"
                onClick={handleClaimAll}
                disabled={claimingAll || claimingRankIds.length > 0}
                aria-busy={claimingAll}
                className="btn-primary text-xs"
              >
                <Sparkles size={15} />
                <span>{claimingAll ? 'Claiming rewards…' : `Claim All Available (${claimableRows.length})`}</span>
              </button>
            )}
            <SegmentedTabs
              ariaLabel="Filter rank rewards"
              value={roadmapFilter}
              onChange={setRoadmapFilter}
              items={[
                { id: 'all', label: 'All', badge: roadmapRows.length },
                { id: 'claimable', label: 'Claimable', badge: claimableRows.length },
                { id: 'claimed', label: 'Claimed', badge: claimedCount },
              ]}
            />
          </div>
        </div>

        {visibleRoadmap.length > 0 ? (
          <div className="divide-y divide-white/[0.08] max-h-[540px] overflow-y-auto">
            {visibleRoadmap.map((row) => (
              <div
                key={row.rank.id}
                className={`p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 ${
                  row.status === 'claimable'
                    ? 'bg-accent-500/[0.08]'
                    : row.status === 'claimed'
                      ? 'bg-accent-sec-500/[0.04]'
                      : ''
                }`}
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <RankBadge rank={row.rank} size="sm" showRing={false} />
                    <span className="font-display text-sm font-bold" style={{ color: getRankTheme(row.rank.id).highlightHex }}>
                      {row.rank.name}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-ink-400">
                      {row.rank.xpRequired.toLocaleString()} XP
                    </span>
                    {row.status === 'locked' && (
                      <span className="font-mono text-xs tabular-nums text-ink-400 inline-flex items-center gap-1">
                        <Lock size={12} />
                        <span>{row.xpRemaining.toLocaleString()} XP remaining</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {row.rewards.map((rw) => (
                      <div
                        key={`${row.rank.id}-${rw.type}-${rw.itemId}`}
                        className="inline-flex items-center gap-1.5 rounded-[3px] border border-white/[0.08] bg-ink-950/65 px-2.5 py-1 text-xs"
                      >
                        <RewardTypeIcon type={rw.type} />
                        <span className="font-medium text-ink-100">{rw.name}</span>
                        <span className="font-mono text-xs uppercase" style={{ color: rw.rarityColor }}>
                          {rw.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="shrink-0">
                  {row.status === 'claimable' ? (
                    <button
                      type="button"
                      onClick={() => void handleClaimRank(row.rank.id, row.rank.name)}
                      disabled={claimingAll || claimingRankIds.includes(row.rank.id)}
                      aria-busy={claimingAll || claimingRankIds.includes(row.rank.id)}
                      className="btn-primary px-3.5 text-xs"
                    >
                      <Sparkles size={14} />
                      <span>{claimingRankIds.includes(row.rank.id) ? 'Claiming…' : 'Claim'}</span>
                    </button>
                  ) : row.status === 'claimed' ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent-sec-400">
                      <CheckCircle2 size={14} />
                      <span>Claimed</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-400">
                      <Lock size={13} />
                      <span>Locked</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<Sparkles size={19} />}
              title="No ranks in this filter"
              description="Earn XP across Quests, Training, and Study to unlock higher Rank rewards."
            />
          </div>
        )}
      </section>

      {/* 3. Integrated Study Progress Overview */}
      <section className="sv-panel overflow-hidden" aria-label="Study mastery profile metrics">
        <div className="p-5 sm:p-6 flex items-center justify-between border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-accent-sec-400">Study Telemetry</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Study Progress &amp; Focus Habits</h2>
          </div>
          <BookOpen size={19} className="text-accent-sec-400" />
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-4">
            <ProgressBar
              value={studyAnalytics.dailyGoalPercent}
              label="Daily Study Goal"
              valueText={`${studyAnalytics.todayMinutes} / ${studyGoals.dailyTargetMinutes} min (${studyAnalytics.dailyGoalPercent}%)`}
              tone="accent"
            />
            <ProgressBar
              value={studyAnalytics.weeklyGoalPercent}
              label="Weekly Study Goal"
              valueText={`${studyAnalytics.weeklyMinutes} / ${studyGoals.weeklyTargetMinutes} min (${studyAnalytics.weeklyGoalPercent}%)`}
              tone="emerald"
            />
            <div className="grid grid-cols-3 divide-x divide-white/[0.08] border border-white/[0.08] rounded-[4px] bg-ink-950/55">
              <div className="p-3 text-center">
                <span className="eyebrow-label block">Study Streak</span>
                <strong className="mt-1 block font-mono text-sm font-bold text-ink-100">
                  {studyAnalytics.studyStreak}d
                </strong>
              </div>
              <div className="p-3 text-center">
                <span className="eyebrow-label block">14D Active</span>
                <strong className="mt-1 block font-mono text-sm font-bold text-ink-100">
                  {studyAnalytics.consistency14dPercent}%
                </strong>
              </div>
              <div className="p-3 text-center">
                <span className="eyebrow-label block">Total Hours</span>
                <strong className="mt-1 block font-mono text-sm font-bold text-ink-100">
                  {studyAnalytics.totalHours}h
                </strong>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <span className="eyebrow-label text-ink-400 block">Top Focus Subjects</span>
            {studyAnalytics.subjectBreakdown.some((s) => s.totalMinutes > 0) ? (
              <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-[4px] bg-ink-950/55">
                {studyAnalytics.subjectBreakdown
                  .filter((s) => s.totalMinutes > 0)
                  .slice(0, 4)
                  .map((item) => (
                    <div key={item.subjectId ?? item.title} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-2.5 w-2.5 rounded-[2px] shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="font-semibold text-ink-100 truncate">{item.title}</span>
                      </div>
                      <span className="font-mono tabular-nums text-ink-300 shrink-0">
                        {item.totalMinutes}m ({item.sharePercent}%)
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-ink-400 border border-white/[0.08] rounded-[4px] bg-ink-950/45 p-4">
                No study sessions recorded yet. Visit the Study tab to track your first subject block.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 3b. Personal Code Progression (THE RULES — independent from XP & Rank) */}
      <PersonalCodeProfileSection onOpenRules={onOpenRules} />

      {/* 4. Unified Equipment Locker */}
      <section className="sv-panel overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-accent-400">Earned Equipment Locker</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Profile Loadout</h2>
            <p className="text-xs text-ink-400 mt-0.5">
              Equip claimed Titles, Frames, Auras, Weapons, and Shields onto your Hunter Dossier.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="eyebrow-label">Banner:</span>
            <div className="flex flex-wrap gap-1.5">
              {BANNER_PRESETS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Set banner color ${color}`}
                  onClick={() => updateProfile({ bannerColor: color })}
                  style={{ background: color }}
                  className={`h-11 w-11 rounded-[4px] border-2 transition ${
                    state.bannerColor === color ? 'border-white scale-105' : 'border-transparent hover:scale-105'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-x divide-y divide-white/[0.08]">
          <LoadoutSlot
            title={`Titles (${unlockedTitles.length})`}
            toneClass="text-accent-400"
            hasEquipped={Boolean(state.equipped.title)}
            onClear={() => unequipItem('title')}
            emptyCopy="Claim Rank Rewards above to unlock Hunter titles."
          >
            {unlockedTitles.map((t) => {
              const active = state.equipped.title === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => (active ? unequipItem('title') : equipItem('title', t.id))}
                  className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-semibold transition ${
                    active
                      ? 'border-accent-400 bg-accent-500/20 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </LoadoutSlot>

          <LoadoutSlot
            title={`Avatar Frames (${unlockedFrames.length})`}
            toneClass="text-accent-sec-400"
            hasEquipped={Boolean(state.equipped.frame)}
            onClear={() => unequipItem('frame')}
            emptyCopy="Unlock progression milestones to earn avatar frames."
          >
            {unlockedFrames.map((f) => {
              const active = state.equipped.frame === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => (active ? unequipItem('frame') : equipItem('frame', f.id))}
                  className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-semibold flex items-center gap-2 transition ${
                    active
                      ? 'border-accent-sec-400 bg-accent-sec-500/15 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: f.color }} />
                  <span>{f.name}</span>
                </button>
              );
            })}
          </LoadoutSlot>

          <LoadoutSlot
            title={`Rank Auras (${unlockedAuras.length})`}
            toneClass="text-accent-400"
            hasEquipped={Boolean(state.equipped.aura)}
            onClear={() => unequipItem('aura')}
            emptyCopy="Claim Rank Rewards above as your XP increases."
          >
            {unlockedAuras.map((a) => {
              const active = state.equipped.aura === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => (active ? unequipItem('aura') : equipItem('aura', a.id))}
                  className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-semibold flex items-center gap-2 transition ${
                    active
                      ? 'border-accent-400 bg-accent-500/20 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: a.displayColor }} />
                  <span>{a.name}</span>
                </button>
              );
            })}
          </LoadoutSlot>

          <LoadoutSlot
            title={`Weapons (${unlockedWeapons.length})`}
            toneClass="text-danger-400"
            hasEquipped={Boolean(state.equipped.weapon)}
            onClear={() => unequipItem('weapon')}
            emptyCopy="Claim Rank Rewards above to unlock weapons."
          >
            {unlockedWeapons.map((w) => {
              const active = state.equipped.weapon === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => (active ? unequipItem('weapon') : equipItem('weapon', w.id))}
                  className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-semibold flex items-center gap-1.5 transition ${
                    active
                      ? 'border-danger-400 bg-danger-500/20 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  <Swords size={13} />
                  <span>{w.name}</span>
                </button>
              );
            })}
          </LoadoutSlot>

          <LoadoutSlot
            title={`Shields (${unlockedShields.length})`}
            toneClass="text-accent-sec-400"
            hasEquipped={Boolean(state.equipped.shield)}
            onClear={() => unequipItem('shield')}
            emptyCopy="Claim Rank Rewards above to unlock shields."
          >
            {unlockedShields.map((s) => {
              const active = state.equipped.shield === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => (active ? unequipItem('shield') : equipItem('shield', s.id))}
                  className={`min-h-[44px] px-3 rounded-[4px] border text-xs font-semibold flex items-center gap-1.5 transition ${
                    active
                      ? 'border-accent-sec-400 bg-accent-sec-500/20 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  <Shield size={13} />
                  <span>{s.name}</span>
                </button>
              );
            })}
          </LoadoutSlot>
        </div>
      </section>

      {/* 5. Attributes & Recent Records Split Panel */}
      <div className="sv-panel grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] overflow-hidden">
        <section className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow-label text-accent-sec-400">Attribute Register</p>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Verified Metrics</h2>
            </div>
            <Target size={18} className="text-accent-sec-400" />
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-[4px] bg-ink-950/50">
            <AttrTile label="Strength" value={`${state.workoutSessions.length} sessions`} />
            <AttrTile label="Endurance" value={formatDuration(state.totalWorkoutSeconds)} />
            <AttrTile label="Intellect" value={formatStudyDuration(studyAnalytics.totalMinutes * 60)} />
            <AttrTile
              label="Discipline"
              value={disciplineAverage === null ? 'Not tracked' : `${disciplineAverage}% avg`}
            />
            <AttrTile label="Consistency" value={`${state.streak}-day streak`} />
            <AttrTile label="Study Streak" value={`${studyAnalytics.studyStreak}-day streak`} />
          </div>
        </section>

        <section className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow-label text-accent-400">Progression Log</p>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Recent Daily Records</h2>
            </div>
            <CalendarDays size={18} className="text-accent-400" />
          </div>
          {recentRecord.length > 0 ? (
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {recentRecord.map((day) => (
                <div key={day.date} className="py-2.5 flex items-center gap-3">
                  <div className="text-accent-sec-400 shrink-0">
                    {day.allMainDone ? <CheckCircle2 size={17} /> : <Clock3 size={17} className="text-ink-400" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-mono font-bold text-ink-100">{day.date}</p>
                    <p className="text-xs text-ink-400">
                      {day.allMainDone ? 'All main quests complete' : 'Recorded activity'}
                    </p>
                  </div>
                  <strong className="font-mono text-xs font-bold tabular-nums text-accent-400">
                    +{(Number(day.xpGained) || 0).toLocaleString()} XP
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CalendarDays size={18} />}
              title="No saved daily records yet"
              description="Complete quests, study blocks, or training sessions to log your daily progression."
            />
          )}
        </section>
      </div>

      {/* 6. Earned Badges & Account Honors */}
      <section className="sv-panel overflow-hidden">
        <div className="p-5 sm:p-6 flex items-center justify-between border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-accent-400">Honors</p>
            <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Earned Badges &amp; Honors</h2>
          </div>
          <Trophy size={18} className="text-accent-400" />
        </div>

        <div className="p-5 sm:p-6">
          {state.achievements.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[...state.achievements]
                .sort((a, b) => b.unlockedAt - a.unlockedAt)
                .slice(0, 8)
                .map((item) => {
                  const badge = BADGES.find((b) => b.id === item.id);
                  return (
                    <div key={item.id} className="border border-white/[0.09] rounded-[4px] bg-ink-950/60 p-3.5 flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] bg-accent-500/15 text-accent-400">
                        <BadgeHonorIcon badgeId={item.id} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink-100 truncate capitalize">
                          {badge?.name || item.id.replace(/[_-]/g, ' ')}
                        </p>
                        <p className="text-xs font-mono text-ink-400">
                          {new Date(item.unlockedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  );
                })}
            </div>
          ) : (
            <EmptyState
              icon={<Trophy size={18} />}
              title="No honors earned yet"
              description="Complete career milestones and rank thresholds to record honors on your profile."
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-t border-white/[0.08] bg-ink-950/50 text-xs">
          <div className="p-4">
            <span className="eyebrow-label block">Member Since</span>
            <strong className="mt-1 block font-mono text-ink-100">
              {new Date(state.createdAt).toLocaleDateString()}
            </strong>
          </div>
          <div className="p-4">
            <span className="eyebrow-label block">Full-Clear Days</span>
            <strong className="mt-1 block font-mono tabular-nums text-ink-100">{fullClearDays}</strong>
          </div>
          <div className="p-4">
            <span className="eyebrow-label block">Current Rank</span>
            <strong className="mt-1 block font-display" style={{ color: rankTheme.highlightHex }}>
              {rank.name}
            </strong>
          </div>
        </div>
      </section>
    </div>
  );
}

function BadgeHonorIcon({ badgeId }: { badgeId: string }) {
  switch (badgeId) {
    case 'first_steps':
      return <Target size={18} />;
    case 'week_streak':
    case 'rank_s':
      return <Flame size={18} />;
    case 'month_streak':
    case 'no_skip':
      return <Shield size={18} />;
    case 'first_dungeon':
      return <Swords size={18} />;
    case 'boss_slayer':
      return <Skull size={18} />;
    case 'dungeon_conqueror':
    case 'rank_monarch':
      return <Crown size={18} />;
    case 'rank_d':
    case 'rank_shadow':
      return <Zap size={18} />;
    case 'aura_collector':
    case 'legendary_aura':
      return <Sparkles size={18} />;
    case 'secret_finder':
      return <Key size={18} />;
    case 'perfect_day':
      return <CheckCircle2 size={18} />;
    case 'spin_lucky':
      return <Dices size={18} />;
    default:
      return <Award size={18} />;
  }
}

function RewardTypeIcon({ type }: { type: 'aura' | 'weapon' | 'shield' | 'title' }) {
  if (type === 'weapon') return <Swords size={12} className="text-danger-400 shrink-0" />;
  if (type === 'shield') return <Shield size={12} className="text-accent-sec-400 shrink-0" />;
  if (type === 'title') return <Crown size={12} className="text-accent-400 shrink-0" />;
  return <Sparkles size={12} className="text-accent-400 shrink-0" />;
}

function ProfileStatCell({
  label,
  value,
  detail,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`px-4 py-4 sm:px-6 ${accent ? 'bg-accent-500/[0.07]' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow-label">{label}</span>
        <span className="text-accent-400">{icon}</span>
      </div>
      <div className="mt-1.5 font-display text-xl sm:text-2xl font-bold tracking-tight text-ink-100 tabular-nums">
        {value}
      </div>
      <p className="mt-1 text-xs text-ink-400 truncate">{detail}</p>
    </div>
  );
}

function LoadoutSlot({
  title,
  toneClass,
  hasEquipped,
  onClear,
  emptyCopy,
  children,
}: {
  title: string;
  toneClass: string;
  hasEquipped: boolean;
  onClear: () => void;
  emptyCopy: string;
  children: React.ReactNode[];
}) {
  return (
    <div className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className={`eyebrow-label ${toneClass}`}>{title}</span>
        {hasEquipped && (
          <button type="button" onClick={onClear} className="text-xs text-ink-400 hover:text-ink-100 min-h-[44px] px-3">
            Clear
          </button>
        )}
      </div>
      {children.length > 0 ? (
        <div className="flex flex-wrap gap-2">{children}</div>
      ) : (
        <p className="text-xs text-ink-400">{emptyCopy}</p>
      )}
    </div>
  );
}

function AttrTile({ label, value }: { label: string; value: string }) {
  const untracked = value === 'Not tracked';
  return (
    <div className="p-3.5">
      <span className="eyebrow-label block">{label}</span>
      <strong className={`mt-1 block text-xs font-semibold tabular-nums ${untracked ? 'text-ink-400' : 'text-ink-100'}`}>
        {value}
      </strong>
    </div>
  );
}
