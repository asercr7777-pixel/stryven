import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Circle,
  Clock3,
  Dumbbell,
  Flame,
  Quote,
  RefreshCw,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { getRankByXp, getNextRank } from '../data/ranks';
import { AURAS, FRAMES, TITLES } from '../data/collections';
import { DAILY_CHALLENGES } from '../data/tasks';
import { BOSS_CHALLENGES } from '../data/challenges';
import {
  calculateAverageDiscipline,
  countTotalCompletedQuests,
  evaluateRequirement,
  sanitizeCssHexColor,
  snapshotFromState,
} from '../lib/progression';
import { formatDuration } from '../lib/format';
import { getDailyQuote } from '../lib/quotes';
import { UserAvatar } from '../components/ui/UserAvatar';
import { RankBadge } from '../components/ui/RankBadge';
import { XpBar } from '../components/ui/XpBar';
import { MetricRing } from '../components/ui/MetricRing';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { EmptyState } from '../components/ui/EmptyState';
import type { ViewId } from '../lib/navigation';

interface DashboardProps {
  onNavigate: (v: ViewId) => void;
}

type ChartRange = '7' | '14' | '30';

function dateKeyLocal(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function secondsUntilMidnight(): number {
  const next = new Date();
  next.setHours(24, 0, 0, 0);
  return Math.max(0, Math.floor((next.getTime() - Date.now()) / 1000));
}

function ResetCountdown() {
  const [refreshSeconds, setRefreshSeconds] = useState(secondsUntilMidnight);

  useEffect(() => {
    const update = () => setRefreshSeconds(secondsUntilMidnight());
    const timer = window.setInterval(update, 1000);
    update();
    return () => window.clearInterval(timer);
  }, []);

  const hh = String(Math.floor(refreshSeconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((refreshSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(refreshSeconds % 60).padStart(2, '0');

  return <span className="tabular-nums">{hh}:{mm}:{ss}</span>;
}

interface TrajectoryPoint {
  date: string;
  label: string;
  xp: number;
}

function XpTrajectoryChart({ data }: { data: TrajectoryPoint[] }) {
  const [activeIndex, setActiveIndex] = useState<number>(() => Math.max(0, data.length - 1));
  const safeIndex = Math.min(Math.max(0, activeIndex), Math.max(0, data.length - 1));

  const width = 760;
  const height = 220;
  const padX = 44;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxXp = Math.max(200, ...data.map((d) => d.xp));
  const points = data.map((d, idx) => {
    const x = data.length <= 1 ? padX + plotW / 2 : padX + (idx / (data.length - 1)) * plotW;
    const y = padTop + plotH - (d.xp / maxXp) * plotH;
    return { ...d, x, y };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
    : '';

  const activePoint = points[safeIndex];
  const gridLevels = [0, 0.5, 1];
  const xStep = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <span className="text-ink-400">Select or hover a point to inspect daily XP</span>
        {activePoint && (
          <div className="border border-white/[0.12] rounded-md bg-ink-950/75 px-3 py-1.5 flex items-center gap-2 text-ink-100 tabular-nums">
            <span className="text-ink-400">{activePoint.label}:</span>
            <strong className="text-accent-400">+{activePoint.xp.toLocaleString()} XP</strong>
          </div>
        )}
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[220px] select-none"
          role="img"
          aria-label="XP earned trajectory chart"
        >
          <defs>
            <linearGradient id="obsidianXpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--accent-500))" stopOpacity="0.34" />
              <stop offset="100%" stopColor="rgb(var(--accent-500))" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {gridLevels.map((ratio) => {
            const y = padTop + plotH * (1 - ratio);
            const labelVal = Math.round(maxXp * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padX}
                  y1={y}
                  x2={width - padX}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray={ratio === 0 ? undefined : '4 4'}
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="rgb(var(--ink-400))"
                  fontSize="12"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#obsidianXpGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="rgb(var(--accent-400))"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {points.map((pt, idx) => {
            const isSelected = idx === safeIndex;
            const showLabel = idx % xStep === 0 || idx === points.length - 1;
            const bandW = points.length > 1 ? plotW / (points.length - 1) : plotW;
            return (
              <g key={pt.date}>
                {showLabel && (
                  <text
                    x={pt.x}
                    y={height - 10}
                    textAnchor="middle"
                    fill="rgb(var(--ink-400))"
                    fontSize="12"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pt.label}
                  </text>
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 5 : 3}
                  fill={isSelected ? 'rgb(var(--accent-sec-400))' : 'rgb(var(--accent-400))'}
                  stroke="rgb(var(--bg-canvas))"
                  strokeWidth="2"
                />
                <rect
                  x={pt.x - bandW / 2}
                  y={padTop}
                  width={Math.max(12, bandW)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => setActiveIndex(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const { state, toggleCoreTask, toggleCustomTask } = useStore();
  const [range, setRange] = useState<ChartRange>('14');
  const [quoteOffset, setQuoteOffset] = useState(0);

  const rank = getRankByXp(state.xp);
  const nextRank = getNextRank(state.xp);
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);

  const core = state.mainTasks.filter((t) => t.enabled);
  const missions = [
    ...core.map((task) => ({
      id: task.id,
      label: task.label,
      xp: task.points,
      done: Boolean(state.coreCompleted[task.id]),
      custom: false,
    })),
    ...state.customTasks.map((task) => ({
      id: task.id,
      label: task.label,
      xp: task.points,
      done: Boolean(state.customCompleted[task.id]),
      custom: true,
    })),
  ];

  const completedToday = missions.filter((m) => m.done).length;
  const missionPct = missions.length ? Math.round((completedToday / missions.length) * 100) : 0;
  const totalQuestsRecorded = countTotalCompletedQuests(state);
  const lastSession = [...state.workoutSessions].sort((a, b) => b.completedAt - a.completedAt)[0];
  const disciplineAverage = calculateAverageDiscipline(state);

  const nextRankProgress = nextRank
    ? Math.max(0, Math.min(100, ((state.xp - rank.xpRequired) / Math.max(1, nextRank.xpRequired - rank.xpRequired)) * 100))
    : 100;

  const equippedTitle = TITLES.find((item) => item.id === state.equipped.title);
  const equippedAura = AURAS.find((item) => item.id === state.equipped.aura);
  const equippedFrame = FRAMES.find((item) => item.id === state.equipped.frame);

  const todayStrKey = dateKeyLocal(now);
  const dailyQuote = useMemo(() => getDailyQuote(todayStrKey, quoteOffset), [todayStrKey, quoteOffset]);
  const historyMap = useMemo(() => new Map(state.history.map((d) => [d.date, d])), [state.history]);

  const numericRange = Number(range);
  const chartData = useMemo(() => {
    const rows: TrajectoryPoint[] = [];
    for (let offset = numericRange - 1; offset >= 0; offset--) {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      const key = dateKeyLocal(d);
      const rec = historyMap.get(key);
      rows.push({
        date: key,
        label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        xp: key === todayStrKey ? state.dailyXp : rec?.xpGained ?? 0,
      });
    }
    return rows;
  }, [numericRange, historyMap, todayStrKey, state.dailyXp]);

  const hasAnyHistory = state.history.length > 0 || state.dailyXp > 0;
  const chartXpSum = chartData.reduce((s, r) => s + r.xp, 0);

  const activeChallenges = DAILY_CHALLENGES.filter((c) => state.dailyChallengeIds.includes(c.id));
  const snap = snapshotFromState(state);
  const nextBossChallenge =
    BOSS_CHALLENGES.find((b) => !state.bossDefeated?.[b.id]) ?? BOSS_CHALLENGES[BOSS_CHALLENGES.length - 1];
  const nextBossEval = evaluateRequirement(nextBossChallenge.requirement, snap);

  const recentActivity = useMemo(() => {
    const workoutEvents = state.workoutSessions.map((s) => ({
      id: `w-${s.id}`,
      title: `${s.type.toUpperCase()} Training`,
      detail: `${formatDuration(s.durationSeconds)} logged`,
      at: s.completedAt,
      kind: 'training' as const,
    }));
    const dayEvents = state.history.map((h) => ({
      id: `d-${h.date}`,
      title: h.allMainDone ? 'All Main Quests Completed' : 'Daily Activity Saved',
      detail: `${h.date} · +${h.xpGained.toLocaleString()} XP`,
      at: new Date(`${h.date}T20:00:00`).getTime(),
      kind: 'daily' as const,
    }));
    return [...workoutEvents, ...dayEvents].sort((a, b) => b.at - a.at).slice(0, 5);
  }, [state.workoutSessions, state.history]);

  return (
    <div className="space-y-7">
      {/* 1. Architectural Command Overview Stage */}
      <section className="sv-monolith overflow-hidden" aria-label="Command Overview">
        <div className="h-[2px] w-full bg-gradient-to-r from-accent-500/90 via-accent-sec-400/70 to-transparent" />

        <div className="grid grid-cols-1 xl:grid-cols-12 items-center gap-6 p-6 sm:p-8">
          <div className="xl:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <UserAvatar
                avatar={state.avatar}
                rank={rank}
                size="lg"
                frameColor={equippedFrame?.color}
              />
              <div className="min-w-0 flex-1">
                <p className="eyebrow-label text-accent-sec-400">
                  {greeting} · {dateLabel}
                </p>
                <h1
                  className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight truncate"
                  style={{ color: state.nameColor ? sanitizeCssHexColor(state.nameColor, '') || undefined : undefined }}
                >
                  {state.username || 'Hunter'}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-300">
                  <span className="font-semibold" style={{ color: rank.color }}>
                    {rank.name}
                  </span>
                  <span className="text-ink-600" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Level {state.level}</span>
                  {equippedTitle && (
                    <>
                      <span className="text-ink-600" aria-hidden="true">·</span>
                      <span className="text-ink-200">{equippedTitle.name}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={() => onNavigate('workout')} className="btn-primary">
                <Dumbbell size={16} />
                <span>Start Training</span>
                <ArrowUpRight size={15} />
              </button>
              <button type="button" onClick={() => onNavigate('quests')} className="btn-ghost">
                <Target size={16} />
                <span>Open Quests</span>
              </button>
              <button type="button" onClick={() => onNavigate('evolution')} className="btn-ghost">
                <TrendingUp size={16} />
                <span>Evolution</span>
              </button>
            </div>
          </div>

          <div className="xl:col-span-5 xl:pl-7 xl:border-l xl:border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="eyebrow-label">Total Progression</span>
                <p className="mt-1 font-display text-2xl sm:text-3xl font-bold tabular-nums text-ink-100">
                  {state.xp.toLocaleString()} <span className="text-sm font-mono text-ink-400">XP</span>
                </p>
              </div>
              <RankBadge rank={rank} size="md" auraColor={equippedAura?.color} />
            </div>

            <XpBar xp={state.xp} />

            <ProgressBar
              value={nextRankProgress}
              label={nextRank ? `Until ${nextRank.name}` : 'Maximum Rank Reached'}
              valueText={
                nextRank
                  ? `${Math.max(0, nextRank.xpRequired - state.xp).toLocaleString()} XP (${Math.round(nextRankProgress)}%)`
                  : '100%'
              }
              tone="accent"
            />

            <div className="pt-2 border-t border-white/[0.08]">
              <ProgressBar
                value={state.dailyXp}
                max={10000}
                label="Daily XP Cap"
                valueText={`${state.dailyXp.toLocaleString()} / 10,000 XP`}
                tone="emerald"
              />
            </div>
          </div>
        </div>

        {/* Bottom 4-Cell Telemetry Bar */}
        <div
          className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-t border-white/[0.08] bg-ink-950/60"
          aria-label="Key metrics"
        >
          <TelemetryCell
            accent
            icon={<Zap size={16} />}
            label="Total XP"
            value={state.xp.toLocaleString()}
            detail={`Level ${state.level}`}
          />
          <TelemetryCell
            icon={<CheckCircle2 size={16} />}
            label="Quests Completed"
            value={String(totalQuestsRecorded)}
            detail={`${completedToday}/${missions.length} confirmed today`}
          />
          <TelemetryCell
            icon={<Dumbbell size={16} />}
            label="Training Sessions"
            value={String(state.workoutSessions.length)}
            detail={`${formatDuration(state.totalWorkoutSeconds)} logged`}
          />
          <TelemetryCell
            icon={<Flame size={16} />}
            label="Current Streak"
            value={`${state.streak} ${state.streak === 1 ? 'day' : 'days'}`}
            detail={`Best: ${state.bestStreak}d · ${state.lastActiveDate === todayStrKey ? 'Active today' : 'Pending today'}${
              state.streakShield > 0 ? ` · ${state.streakShield} shield${state.streakShield > 1 ? 's' : ''}` : ''
            }`}
          />
        </div>
      </section>

      {/* 2. Primary Workspace: Mission Ledger (Left 7 Cols) + Training Readiness & Principle (Right 5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
          <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08]">
            <div>
              <p className="eyebrow-label text-accent-400">
                Daily Quests · Resets in <ResetCountdown />
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Today&apos;s Mission Ledger</h2>
              <p className="text-xs text-ink-400 mt-0.5 tabular-nums">
                {completedToday} of {missions.length} quests confirmed today
              </p>
            </div>
            <div className="flex items-center gap-3">
              <MetricRing percent={missionPct} size={60} strokeWidth={5} valueLabel={`${missionPct}%`} />
              <button type="button" onClick={() => onNavigate('quests')} className="btn-ghost text-xs">
                <span>All Quests</span>
                <ArrowUpRight size={14} />
              </button>
            </div>
          </div>

          {missions.length > 0 ? (
            <div className="divide-y divide-white/[0.08]">
              {missions.slice(0, 6).map((mission) => (
                <div
                  key={mission.id}
                  className={`flex items-center gap-3 px-4 sm:px-6 py-3 transition-colors ${
                    mission.done ? 'bg-emerald-500/[0.06]' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={mission.done}
                    onClick={() => (mission.custom ? toggleCustomTask(mission.id) : toggleCoreTask(mission.id))}
                    aria-label={mission.done ? `${mission.label} completed` : `Complete ${mission.label}`}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition ${
                      mission.done
                        ? 'text-emerald-400 cursor-default'
                        : 'text-ink-400 hover:bg-white/[0.06] hover:text-accent-400'
                    }`}
                  >
                    {mission.done ? <CheckCircle2 size={21} /> : <Circle size={21} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium truncate ${mission.done ? 'line-through text-ink-400' : 'text-ink-100'}`}>
                      {mission.label}
                    </p>
                    <p className="text-xs font-mono text-ink-400">
                      {mission.custom ? 'Extra Quest' : 'Main Quest'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-accent-400 shrink-0">
                    +{mission.xp} XP
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6">
              <EmptyState
                icon={<Target size={20} />}
                title="No active quests"
                description="Create your first daily quest in Quests to begin tracking XP."
                action={
                  <button type="button" onClick={() => onNavigate('quests')} className="btn-primary text-xs">
                    Add Quests
                  </button>
                }
              />
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          {/* Integrated Training Chamber Readiness */}
          <section className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
            <div className="p-5 sm:p-6 flex items-start justify-between gap-3 border-b border-white/[0.08]">
              <div>
                <p className="eyebrow-label text-accent-sec-400">Physical Split</p>
                <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Training Chamber</h2>
                <p className="text-xs text-ink-400 mt-0.5">6-day split with live session &amp; rest timers.</p>
              </div>
              <Dumbbell size={19} className="text-accent-sec-400 shrink-0 mt-1" />
            </div>

            <div className="px-5 sm:px-6 py-4 border-b border-white/[0.08]">
              {lastSession ? (
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-500/15 text-accent-400">
                    <Clock3 size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="eyebrow-label">Last Session</p>
                    <p className="text-sm font-semibold text-ink-100 truncate mt-0.5">
                      {lastSession.type.toUpperCase()} Training
                    </p>
                    <p className="text-xs text-ink-400 tabular-nums mt-0.5">
                      {new Intl.DateTimeFormat(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(lastSession.completedAt)}{' '}
                      · {formatDuration(lastSession.durationSeconds)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-400 leading-relaxed">
                  No workout recorded yet. Open Training to run your live session timer and log sets and reps.
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08] bg-ink-950/45">
              <div className="p-3.5 text-center">
                <span className="eyebrow-label block">Sessions</span>
                <strong className="mt-1 block font-display text-lg font-bold tabular-nums text-ink-100">
                  {state.workoutSessions.length}
                </strong>
              </div>
              <div className="p-3.5 text-center">
                <span className="eyebrow-label block">Duration</span>
                <strong className="mt-1 block font-display text-lg font-bold tabular-nums text-ink-100">
                  {formatDuration(state.totalWorkoutSeconds)}
                </strong>
              </div>
              <div className="p-3.5 text-center">
                <span className="eyebrow-label block">Today</span>
                <strong className="mt-1 block font-display text-sm font-bold text-ink-100">
                  {state.workoutsCompletedToday > 0 ? 'Logged' : 'Pending'}
                </strong>
              </div>
            </div>

            <div className="p-4 sm:px-6">
              <button type="button" onClick={() => onNavigate('workout')} className="btn-ghost w-full">
                <Dumbbell size={16} />
                <span>Open Training</span>
                <ArrowUpRight size={15} />
              </button>
            </div>
          </section>

          {/* Editorial Daily Hunter Principle (Clean Typographic Panel without Accent Border-Left Cliché) */}
          <section
            aria-label="Daily Hunter quote"
            className="border border-white/[0.09] rounded-md bg-ink-950/60 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-accent-sec-400 font-mono">
                <Quote size={14} />
                <span className="uppercase tracking-[0.14em]">{dailyQuote.quote.pillar}</span>
              </div>
              <button
                type="button"
                onClick={() => setQuoteOffset((prev) => prev + 1)}
                aria-label="Rotate daily Hunter quote"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-md text-xs text-ink-300 hover:bg-white/[0.05] hover:text-ink-100 transition"
              >
                <RefreshCw size={13} />
                <span>Next</span>
              </button>
            </div>
            <blockquote className="text-sm font-medium leading-relaxed text-ink-100">
              &ldquo;{dailyQuote.quote.text}&rdquo;
            </blockquote>
            <div className="flex items-center justify-between text-xs text-ink-400 pt-1 border-t border-white/[0.06]">
              <span>— {dailyQuote.quote.author}</span>
              <span className="font-mono tabular-nums">
                {String(dailyQuote.index + 1).padStart(2, '0')} / {String(dailyQuote.total).padStart(2, '0')}
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* 3. Full-Width SVG Weekly Development Graph */}
      <section className="border border-white/[0.1] rounded-md bg-elevated1/65 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow-label text-accent-400">Progress Trajectory</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Weekly Development</h2>
            <p className="text-xs text-ink-400 mt-0.5 tabular-nums">
              {chartXpSum.toLocaleString()} XP recorded across the selected {numericRange}-day window
            </p>
          </div>
          <SegmentedTabs
            ariaLabel="Development window"
            value={range}
            onChange={setRange}
            items={[
              { id: '7', label: '7D' },
              { id: '14', label: '14D' },
              { id: '30', label: '30D' },
            ]}
          />
        </div>

        {hasAnyHistory ? (
          <XpTrajectoryChart data={chartData} />
        ) : (
          <EmptyState
            icon={<BarChart3 size={20} />}
            title="No daily history recorded yet"
            description="Complete a quest or workout session today to populate your development curve."
          />
        )}
      </section>

      {/* 4. Unified 3-Column Hairline Telemetry Directory (Attributes | Trials | Activity) */}
      <div className="border border-white/[0.1] rounded-md bg-elevated1/65 grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08] overflow-hidden">
        <section className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow-label text-accent-sec-400">Attribute Summary</p>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Tracked Metrics</h2>
            </div>
            <button type="button" onClick={() => onNavigate('evolution')} className="btn-ghost px-3 text-xs">
              Details
            </button>
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.08] border border-white/[0.08] rounded-md bg-ink-950/50">
            <AttrCell label="Strength" value={`${state.workoutSessions.length} sessions`} />
            <AttrCell label="Endurance" value={formatDuration(state.totalWorkoutSeconds)} />
            <AttrCell label="Discipline" value={disciplineAverage === null ? 'Not tracked' : `${disciplineAverage}%`} />
            <AttrCell label="Consistency" value={`${state.streak}d streak`} />
            <AttrCell label="Mobility" value="Not tracked" />
            <AttrCell label="Focus" value="Not tracked" />
          </div>
        </section>

        <section className="p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="eyebrow-label text-gold-400">Active Challenges</p>
                <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Trials &amp; Boss</h2>
              </div>
              <Trophy size={18} className="text-gold-400 shrink-0" />
            </div>

            <div className="border-y border-white/[0.08] py-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink-100">{nextBossChallenge.title}</span>
                <span className="font-mono text-gold-400 tabular-nums">{nextBossEval.pct}%</span>
              </div>
              <p className="text-xs text-ink-400 line-clamp-2">{nextBossChallenge.description}</p>
              <ProgressBar value={nextBossEval.pct} compact tone="gold" />
            </div>

            <div className="divide-y divide-white/[0.08]">
              {activeChallenges.slice(0, 2).map((ch) => {
                const done = Boolean(state.dailyChallengeCompleted[ch.id]);
                const met = ch.check(state);
                return (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <span className="truncate text-ink-200">{ch.label}</span>
                    <span className={`font-mono shrink-0 ${done ? 'text-emerald-400' : met ? 'text-gold-400' : 'text-ink-400'}`}>
                      {done ? 'Claimed' : met ? 'Ready' : `+${ch.xp} XP`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={() => onNavigate('challenges')} className="btn-ghost w-full text-xs">
            <span>View All Challenges</span>
            <ArrowUpRight size={14} />
          </button>
        </section>

        <section className="p-5 sm:p-6 space-y-4">
          <div>
            <p className="eyebrow-label text-ink-400">Recent Activity</p>
            <h2 className="mt-1 font-display text-lg font-bold text-ink-100">Latest Logs</h2>
          </div>

          {recentActivity.length > 0 ? (
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {recentActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 py-2.5"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/[0.04] text-accent-sec-400">
                    {item.kind === 'training' ? <Dumbbell size={15} /> : <CheckCircle2 size={15} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink-100 truncate">{item.title}</p>
                    <p className="text-xs text-ink-400 truncate">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Clock3 size={18} />}
              title="No recent activity"
              description="Saved quests and workouts appear here chronologically."
            />
          )}
        </section>
      </div>

      {/* Bottom Summary Rail */}
      <footer className="border-t border-white/[0.08] pt-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-ink-400">
        <span className="eyebrow-label text-accent-400">Daily Status</span>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
          <span>
            <strong className="text-ink-100">{completedToday}/{missions.length}</strong> Quests
          </span>
          <span>
            <strong className="text-ink-100">{state.dailyXp.toLocaleString()}</strong> / 10,000 Daily XP
          </span>
          <span>
            <strong className="text-ink-100">
              {state.workoutsCompletedToday > 0 ? 'Training Logged' : 'Training Pending'}
            </strong>
          </span>
        </div>
      </footer>
    </div>
  );
}

function TelemetryCell({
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

function AttrCell({ label, value }: { label: string; value: string }) {
  const untracked = value === 'Not tracked';
  return (
    <div className="p-3">
      <span className="eyebrow-label block">{label}</span>
      <strong className={`mt-1 block text-xs font-semibold tabular-nums ${untracked ? 'text-ink-500' : 'text-ink-100'}`}>
        {value}
      </strong>
    </div>
  );
}
