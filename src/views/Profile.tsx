import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Award,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Crown,
  Dumbbell,
  Pencil,
  Shield,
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
import { RANKS, getRankByXp, getNextRank } from '../data/ranks';
import { AURAS, BADGES, FRAMES, SHIELDS, TITLES, WEAPONS } from '../data/collections';
import {
  calculateAverageDiscipline,
  countFullClearDays,
  countTotalCompletedQuests,
  formatStreakDays,
  sanitizeCssHexColor,
} from '../lib/progression';
import { formatDuration } from '../lib/format';
import { getLocalDateKey } from '../lib/streak';
import { XpBar } from '../components/ui/XpBar';
import { UserAvatar } from '../components/ui/UserAvatar';
import { RankBadge } from '../components/ui/RankBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { uploadBackground } from '../lib/backgroundUpload';
import { isSupabaseConfigured } from '../lib/supabase';
import { toast } from '../components/ui/Toast';

const EMBLEMS = ['🐺', '😈', '👑', '🔥', '⚡', '🌑', '🗡️', '🛡️', '⚔️', '🐉', '👻', '🦅', '🦁', '🐍', '🦊', '🐲'];
const NAME_COLORS = ['#f4c95d', '#a78bfa', '#5cecff', '#76f5bd', '#fb7185', '#38bdf8', '#fbbf24', '#ec4899'];
const BANNER_PRESETS = ['#1e1b4b', '#0c4a6e', '#14532d', '#4c1d95', '#0f172a', '#7f1d1d', '#78350f', '#831843'];

export function Profile() {
  const { state, updateProfile, equipItem, unequipItem, claimRankReward } = useStore();
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [codenameDraft, setCodenameDraft] = useState(state.username);

  const rank = getRankByXp(state.xp);
  const nextRank = getNextRank(state.xp);
  const todayKey = getLocalDateKey();
  const safeBannerColor = sanitizeCssHexColor(state.bannerColor, '#1e1b4b');
  const safeNameColor = state.nameColor ? sanitizeCssHexColor(state.nameColor, '') || undefined : undefined;
  const completedQuests = countTotalCompletedQuests(state);
  const fullClearDays = countFullClearDays(state);
  const disciplineAverage = calculateAverageDiscipline(state);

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

  const claimableRanks = useMemo(
    () => RANKS.filter((r) => state.xp >= r.xpRequired && !state.rankRewardsClaimed.includes(r.id)),
    [state.xp, state.rankRewardsClaimed],
  );

  const recentRecord = useMemo(
    () => [...state.history].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    [state.history],
  );

  const handleSaveCodename = () => {
    const clean = codenameDraft.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (clean.length < 3) {
      toast({ title: 'Codename too short', message: 'Use at least 3 characters.', type: 'error' });
      return;
    }
    updateProfile({ username: clean });
    setEditingIdentity(false);
    toast({ title: 'Codename updated', message: `Active Hunter codename: ${clean}`, type: 'success' });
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hunter Dossier"
        title="Hunter Profile"
        description="Identity dossier, live customization, verified progression stats, and unlocked equipment loadout."
        right={
          <div className="border border-white/[0.12] rounded-md bg-ink-950/75 px-4 py-2 flex items-center gap-2.5 text-xs font-mono">
            <span style={{ color: rank.color }}>{rank.emoji}</span>
            <strong style={{ color: rank.color }}>{rank.name}</strong>
          </div>
        }
      />

      {/* Identity Hero Monolith */}
      <section className="sv-monolith overflow-hidden">
        <div
          className="h-24 w-full border-b border-white/[0.1]"
          style={{
            background: `linear-gradient(125deg, ${safeBannerColor}cc, rgb(var(--bg-canvas)))`,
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
                  className="absolute -bottom-2 -right-2 flex h-11 w-11 items-center justify-center rounded-md border border-white/20 bg-elevated1 text-ink-100 shadow-lg hover:border-accent-400 transition"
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
                  <Crown size={14} className="text-gold-400" />
                  <span>{equippedTitle?.name || 'No title equipped'}</span>
                  {equippedWeapon && (
                    <>
                      <span className="text-ink-600">·</span>
                      <span className="text-accent-400">{equippedWeapon.name}</span>
                    </>
                  )}
                  {equippedShield && (
                    <>
                      <span className="text-ink-600">·</span>
                      <span className="text-accent-sec-400">{equippedShield.name}</span>
                    </>
                  )}
                  <span className="text-ink-600">·</span>
                  <span className="text-ink-400">{user?.email || 'Local profile'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <RankBadge rank={rank} size="md" auraColor={equippedAura?.color} />
              <div className="text-right">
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
                <button type="button" onClick={handleSaveCodename} className="btn-primary text-xs">
                  <Check size={14} />
                  <span>Save Codename</span>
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
                        className={`flex h-11 items-center justify-center rounded-md text-lg border transition ${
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
                        className={`h-11 w-11 rounded-md border-2 transition ${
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
            icon={<Dumbbell size={16} />}
            label="Training Sessions"
            value={String(state.workoutSessions.length)}
            detail={`${formatDuration(state.totalWorkoutSeconds)} logged`}
          />
          <ProfileStatCell
            icon={<Shield size={16} />}
            label="Current Streak"
            value={formatStreakDays(state.streak)}
            detail={`Best: ${formatStreakDays(state.bestStreak)} · ${
              state.lastActiveDate === todayKey ? 'Active today' : 'Pending today'
            }`}
          />
        </div>
      </section>

      {/* Claimable Rank Rewards */}
      {claimableRanks.length > 0 && (
        <section className="border border-gold-500/35 rounded-md bg-gold-500/[0.06] overflow-hidden">
          <div className="p-5 sm:px-6 flex items-center justify-between gap-2 border-b border-gold-500/20">
            <div>
              <p className="eyebrow-label text-gold-400">Rank Milestones Unlocked</p>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Claim Rank Rewards</h2>
            </div>
            <Sparkles size={18} className="text-gold-400" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gold-500/15">
            {claimableRanks.map((r) => (
              <div key={r.id} className="p-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold" style={{ color: r.color }}>
                    {r.emoji} {r.name}
                  </p>
                  <p className="text-xs text-ink-300 truncate mt-0.5">
                    {r.rewards
                      .filter((rw) => rw.type === 'aura' || rw.type === 'title')
                      .map((rw) => rw.label)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (claimRankReward(r.id)) {
                      toast({
                        title: `${r.name} rewards claimed`,
                        message: 'Added to your profile customization.',
                        type: 'reward',
                      });
                    }
                  }}
                  className="btn-primary px-3 text-xs shrink-0"
                >
                  Claim
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unified Equipment Locker */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-accent-400">Earned Equipment Locker</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Profile Loadout</h2>
            <p className="text-xs text-ink-400 mt-0.5">
              Titles, Frames, Auras, Weapons, and Shields unlock by reaching Ranks and Progression Milestones.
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
                  className={`h-11 w-11 rounded-md border-2 transition ${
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
            toneClass="text-gold-400"
            hasEquipped={Boolean(state.equipped.title)}
            onClear={() => unequipItem('title')}
            emptyCopy="Advance Ranks and career milestones to unlock titles."
          >
            {unlockedTitles.map((t) => {
              const active = state.equipped.title === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => (active ? unequipItem('title') : equipItem('title', t.id))}
                  className={`min-h-[44px] px-3 rounded-md border text-xs font-semibold transition ${
                    active
                      ? 'border-gold-400 bg-gold-500/20 text-gold-400'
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
                  className={`min-h-[44px] px-3 rounded-md border text-xs font-semibold flex items-center gap-2 transition ${
                    active
                      ? 'border-accent-sec-400 bg-accent-sec-500/15 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: f.color }} />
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
                  className={`min-h-[44px] px-3 rounded-md border text-xs font-semibold flex items-center gap-2 transition ${
                    active
                      ? 'border-accent-400 bg-accent-500/20 text-ink-100'
                      : 'border-white/[0.1] bg-ink-950/60 text-ink-200 hover:border-white/25'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: a.color }} />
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
            emptyCopy="Advance Ranks and progression milestones to unlock weapons."
          >
            {unlockedWeapons.map((w) => {
              const active = state.equipped.weapon === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => (active ? unequipItem('weapon') : equipItem('weapon', w.id))}
                  className={`min-h-[44px] px-3 rounded-md border text-xs font-semibold flex items-center gap-1.5 transition ${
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
            toneClass="text-emerald-400"
            hasEquipped={Boolean(state.equipped.shield)}
            onClear={() => unequipItem('shield')}
            emptyCopy="Reach streak and defense milestones to unlock shields."
          >
            {unlockedShields.map((s) => {
              const active = state.equipped.shield === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => (active ? unequipItem('shield') : equipItem('shield', s.id))}
                  className={`min-h-[44px] px-3 rounded-md border text-xs font-semibold flex items-center gap-1.5 transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-ink-100'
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

      {/* Attributes & Recent Records Split Panel */}
      <div className="border border-white/[0.1] rounded-md bg-elevated1/65 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] overflow-hidden">
        <section className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow-label text-accent-sec-400">Attribute Register</p>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Verified Metrics</h2>
            </div>
            <Target size={18} className="text-accent-sec-400" />
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-md bg-ink-950/50">
            <AttrTile label="Strength" value={`${state.workoutSessions.length} sessions`} />
            <AttrTile label="Endurance" value={formatDuration(state.totalWorkoutSeconds)} />
            <AttrTile
              label="Discipline"
              value={disciplineAverage === null ? 'Not tracked' : `${disciplineAverage}% avg`}
            />
            <AttrTile label="Consistency" value={`${state.streak}-day streak`} />
            <AttrTile label="Mobility" value="Not tracked" />
            <AttrTile label="Focus" value="Not tracked" />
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
                  <div className="text-emerald-400 shrink-0">
                    {day.allMainDone ? <CheckCircle2 size={17} /> : <Clock3 size={17} className="text-ink-400" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-mono font-bold text-ink-100">{day.date}</p>
                    <p className="text-xs text-ink-400">
                      {day.allMainDone ? 'All main quests complete' : 'Recorded activity'}
                    </p>
                  </div>
                  <strong className="font-mono text-xs font-bold tabular-nums text-accent-400">
                    +{day.xpGained.toLocaleString()} XP
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CalendarDays size={18} />}
              title="No saved daily records yet"
              description="Complete quests or training sessions to log your daily progression."
            />
          )}
        </section>
      </div>

      {/* Earned Badges & Account Honors */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
        <div className="p-5 sm:p-6 flex items-center justify-between border-b border-white/[0.08]">
          <div>
            <p className="eyebrow-label text-gold-400">Honors</p>
            <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Earned Badges &amp; Honors</h2>
          </div>
          <Trophy size={18} className="text-gold-400" />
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
                    <div key={item.id} className="border border-white/[0.09] rounded-md bg-ink-950/60 p-3.5 flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-gold-500/15 text-gold-400">
                        {badge ? <span className="text-lg">{badge.emoji}</span> : <Award size={18} />}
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
            <strong className="mt-1 block font-display" style={{ color: rank.color }}>
              {rank.name}
            </strong>
          </div>
        </div>
      </section>
    </div>
  );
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
          <button type="button" onClick={onClear} className="text-xs text-ink-400 hover:text-ink-100 min-h-[36px] px-2">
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
      <strong className={`mt-1 block text-xs font-semibold tabular-nums ${untracked ? 'text-ink-500' : 'text-ink-100'}`}>
        {value}
      </strong>
    </div>
  );
}
