import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Activity, Clock3, Dumbbell, GitBranch, History, Shield, Target, Zap } from 'lucide-react';
import type { WorkoutSessionRecord } from '../store/types';
import { useStore } from '../store/useStore';
import { getRankByXp, getNextRank } from '../data/ranks';
import { SKILL_NODES, type SkillNode } from '../data/skillTree';
import {
  calculateAverageDiscipline,
  countFullClearDays,
  countTodayCompletedQuests,
  countTotalCompletedQuests,
  evaluateRequirement,
  snapshotFromState,
} from '../lib/progression';
import { formatDuration } from '../lib/format';
import { buildStreakCalendar } from '../lib/streak';
import { PageHeader } from '../components/ui/PageHeader';
import { StatTile } from '../components/ui/StatTile';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { toast } from '../components/ui/Toast';
import { DailyInspector } from '../components/evolution/DailyInspector';
import { SkillTreeGraph } from '../components/evolution/SkillTreeGraph';
import { TimelinePanel } from '../components/evolution/TimelinePanel';

const AnalyticsCharts = lazy(() =>
  import('../components/evolution/AnalyticsCharts').then((m) => ({ default: m.AnalyticsCharts })),
);

type EvolutionTab = 'analytics' | 'attributes' | 'skills' | 'timeline';
type RangeDays = '7' | '14' | '30';

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const todayKey = () => dateKey(new Date());

export function Evolution() {
  const { state, setNote } = useStore();
  const [tab, setTab] = useState<EvolutionTab>('analytics');
  const [range, setRange] = useState<RangeDays>('14');
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [noteDraft, setNoteDraft] = useState(() => state.notes[todayKey()] ?? '');
  const [selectedNode, setSelectedNode] = useState<SkillNode>(SKILL_NODES[0]);

  useEffect(() => {
    setNoteDraft(state.notes[selectedDate] ?? '');
  }, [selectedDate, state.notes]);

  const rank = getRankByXp(state.xp);
  const nextRank = getNextRank(state.xp);
  const today = todayKey();
  const snap = snapshotFromState(state);
  const disciplineAvg = calculateAverageDiscipline(state);
  const totalQuests = countTotalCompletedQuests(state);
  const fullClearDays = countFullClearDays(state);
  const todayQuests = countTodayCompletedQuests(state.coreCompleted, state.customCompleted);

  const historyByDate = useMemo(() => new Map(state.history.map((day) => [day.date, day])), [state.history]);
  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, WorkoutSessionRecord[]>();
    state.workoutSessions.forEach((session) => {
      const key = dateKey(new Date(session.completedAt));
      grouped.set(key, [...(grouped.get(key) ?? []), session]);
    });
    return grouped;
  }, [state.workoutSessions]);

  const numericRange = Number(range);
  const chartData = useMemo(() => {
    const rows = [];
    for (let offset = numericRange - 1; offset >= 0; offset--) {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - offset);
      const key = dateKey(date);
      const record = historyByDate.get(key);
      const current = key === today;
      const core = current ? state.coreCompleted : record?.coreCompleted ?? {};
      const custom = current ? state.customCompleted : record?.customCompleted ?? {};
      const taskCount = Object.values(core).filter(Boolean).length + Object.values(custom).filter(Boolean).length;
      const sessions = sessionsByDate.get(key) ?? [];
      const fallbackWorkout =
        !sessions.length && (current ? state.workoutsCompletedToday > 0 : Boolean(record?.workoutCompleted));
      rows.push({
        date: key,
        label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        xp: current ? state.dailyXp : record?.xpGained ?? 0,
        tasks: taskCount,
        workouts: sessions.length || (fallbackWorkout ? 1 : 0),
        minutes: Math.round(sessions.reduce((sum, session) => sum + session.durationSeconds, 0) / 60),
      });
    }
    return rows;
  }, [
    numericRange,
    historyByDate,
    sessionsByDate,
    today,
    state.coreCompleted,
    state.customCompleted,
    state.dailyXp,
    state.workoutsCompletedToday,
  ]);

  const selectedRecord = historyByDate.get(selectedDate);
  const isToday = selectedDate === today;
  const selCore = isToday ? state.coreCompleted : selectedRecord?.coreCompleted ?? {};
  const selCustom = isToday ? state.customCompleted : selectedRecord?.customCompleted ?? {};
  const completedCore = state.mainTasks.filter((task) => Boolean(selCore[task.id]));
  const completedCustom = state.customTasks.filter((task) => Boolean(selCustom[task.id]));
  const selectedSessions = sessionsByDate.get(selectedDate) ?? [];
  const fallbackWorkout =
    selectedSessions.length === 0 && (isToday ? state.workoutsCompletedToday > 0 : Boolean(selectedRecord?.workoutCompleted));
  const selectedWorkoutCount = selectedSessions.length || (fallbackWorkout ? 1 : 0);
  const selectedDuration = selectedSessions.reduce((sum, session) => sum + session.durationSeconds, 0);
  const selectedXp = isToday ? state.dailyXp : selectedRecord?.xpGained ?? 0;
  const selectedTasks = completedCore.length + completedCustom.length;

  const unlockedSkillCount = useMemo(
    () => SKILL_NODES.filter((n) => evaluateRequirement(n.requirement, snap).unlocked).length,
    [snap],
  );

  const streakCalendar = useMemo(() => {
    const cells = buildStreakCalendar(state.history, today, state.lastActiveDate, 28);
    return cells.map((cell) => {
      if (!cell.isToday) return cell;
      const liveActive =
        cell.active ||
        todayQuests > 0 ||
        state.dailyXp > 0 ||
        state.workoutsCompletedToday > 0 ||
        state.lastActiveDate === today;
      return {
        ...cell,
        active: liveActive,
        xpGained: Math.max(cell.xpGained, state.dailyXp),
        questsCount: Math.max(cell.questsCount, todayQuests),
        workout: cell.workout || state.workoutsCompletedToday > 0,
      };
    });
  }, [state.history, today, state.lastActiveDate, todayQuests, state.dailyXp, state.workoutsCompletedToday]);

  const activeDays28 = useMemo(() => streakCalendar.filter((cell) => cell.active).length, [streakCalendar]);

  const timelineEvents = useMemo(() => {
    const workouts = state.workoutSessions.map((s) => ({
      id: `w-${s.id}`,
      at: s.completedAt,
      title: `${s.type.toUpperCase()} Training Logged`,
      detail: `${formatDuration(s.durationSeconds)} completed`,
      kind: 'workout' as const,
    }));
    const days = state.history.map((h) => ({
      id: `d-${h.date}`,
      at: new Date(`${h.date}T21:00:00`).getTime(),
      title: h.allMainDone ? 'Full-Clear Day' : 'Daily Activity Logged',
      detail: `${h.date} · +${h.xpGained.toLocaleString()} XP · ${h.disciplineScore}% discipline`,
      kind: 'day' as const,
    }));
    const honors = state.achievements.map((a) => ({
      id: `a-${a.id}`,
      at: a.unlockedAt,
      title: `Honor Earned: ${a.id.replace(/[_-]/g, ' ')}`,
      detail: new Date(a.unlockedAt).toLocaleDateString(),
      kind: 'honor' as const,
    }));
    return [...workouts, ...days, ...honors].sort((a, b) => b.at - a.at).slice(0, 30);
  }, [state.workoutSessions, state.history, state.achievements]);

  const handleSaveNote = () => {
    setNote(selectedDate, noteDraft.trim());
    toast({ title: 'Daily note saved', message: `Saved note for ${selectedDate}.`, type: 'success' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Hunter Development"
        title="Evolution"
        description="Unified telemetry across your recorded analytics, real-world attributes, deterministic skill tree, and history timeline."
        right={
          <div className="sv-panel px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono tabular-nums">
            <span style={{ color: rank.color }}>{rank.emoji}</span>
            <span className="font-bold text-ink-100">{rank.name}</span>
            <span className="text-ink-500">·</span>
            <span className="text-ink-300">LVL {state.level}</span>
          </div>
        }
      />

      {/* Module Switcher */}
      <SegmentedTabs
        ariaLabel="Evolution sections"
        value={tab}
        onChange={setTab}
        className="w-full"
        items={[
          { id: 'analytics', label: 'Analytics', icon: <Activity size={15} /> },
          { id: 'attributes', label: 'Attributes', icon: <Shield size={15} /> },
          { id: 'skills', label: 'Skill Tree', icon: <GitBranch size={15} />, badge: `${unlockedSkillCount}/${SKILL_NODES.length}` },
          { id: 'timeline', label: 'Timeline', icon: <History size={15} /> },
        ]}
      />

      {/* TAB A: Progress & Analytics (Lazy Recharts Chunk) */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile accent icon={<Zap size={17} />} label="XP Today" value={state.dailyXp.toLocaleString()} />
            <StatTile icon={<Target size={17} />} label="Quests Today" value={String(todayQuests)} />
            <StatTile
              icon={<Dumbbell size={17} />}
              label="Workouts Today"
              value={String((sessionsByDate.get(today) ?? []).length || state.workoutsCompletedToday)}
            />
            <StatTile
              icon={<Clock3 size={17} />}
              label="Training Today"
              value={formatDuration((sessionsByDate.get(today) ?? []).reduce((s, x) => s + x.durationSeconds, 0))}
            />
          </div>

          <Suspense
            fallback={
              <section className="sv-panel p-8 text-center text-xs font-mono text-ink-400">
                Loading analytics charts…
              </section>
            }
          >
            <AnalyticsCharts chartData={chartData} range={range} onRangeChange={setRange} />
          </Suspense>

          <DailyInspector
            selectedDate={selectedDate}
            today={today}
            onSelectDate={setSelectedDate}
            selectedXp={selectedXp}
            selectedTasks={selectedTasks}
            selectedWorkoutCount={selectedWorkoutCount}
            selectedDuration={selectedDuration}
            completedCore={completedCore}
            completedCustom={completedCustom}
            selectedSessions={selectedSessions}
            noteDraft={noteDraft}
            onNoteDraftChange={setNoteDraft}
            onSaveNote={handleSaveNote}
          />
        </div>
      )}

      {/* TAB B: Attributes */}
      {tab === 'attributes' && (
        <section className="sv-panel p-5 sm:p-6 space-y-5">
          <div>
            <p className="eyebrow-label text-accent-sec-400">Attribute Register</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Tracked &amp; Unmeasured Attributes</h2>
            <p className="text-xs text-ink-400 mt-1">
              Every displayed figure derives strictly from your logged activity. Attributes without dedicated trackers remain clearly marked.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <AttrCard label="Strength" value={`${state.workoutSessions.length} sessions`} note="Verified training count" tracked />
            <AttrCard label="Endurance" value={formatDuration(state.totalWorkoutSeconds)} note="Total timed training" tracked />
            <AttrCard
              label="Discipline"
              value={disciplineAvg === null ? 'Not tracked' : `${disciplineAvg}% avg`}
              note={state.history.length ? `Across ${state.history.length} saved days` : 'No saved daily history yet'}
              tracked={disciplineAvg !== null}
            />
            <AttrCard label="Consistency" value={`${state.streak}d current`} note={`Best streak: ${state.bestStreak} days`} tracked />
            <AttrCard label="Throughput" value={`${totalQuests} quests`} note={`${fullClearDays} full-clear days`} tracked />
            <AttrCard label="Mobility" value="Not tracked" note="No dedicated metric logged" tracked={false} />
            <AttrCard label="Flexibility" value="Not tracked" note="No dedicated metric logged" tracked={false} />
            <AttrCard label="Focus / Learning" value="Not tracked" note="No dedicated metric logged" tracked={false} />
          </div>
        </section>
      )}

      {/* TAB C: Deterministic Skill Tree */}
      {tab === 'skills' && (
        <SkillTreeGraph
          snapshot={snap}
          selectedNode={selectedNode}
          onSelectNode={setSelectedNode}
          unlockedCount={unlockedSkillCount}
        />
      )}

      {/* TAB D: Evolution Timeline */}
      {tab === 'timeline' && (
        <TimelinePanel
          today={today}
          lastActiveDate={state.lastActiveDate}
          streak={state.streak}
          bestStreak={state.bestStreak}
          streakShield={state.streakShield}
          streakCalendar={streakCalendar}
          activeDays28={activeDays28}
          xp={state.xp}
          currentRank={rank}
          nextRank={nextRank}
          timelineEvents={timelineEvents}
        />
      )}
    </div>
  );
}

function AttrCard({ label, value, note, tracked }: { label: string; value: string; note: string; tracked: boolean }) {
  return (
    <article className="sv-well p-4 space-y-1.5">
      <span className="eyebrow-label block">{label}</span>
      <strong className={`block font-display text-lg font-bold tabular-nums ${tracked ? 'text-ink-100' : 'text-ink-500'}`}>
        {value}
      </strong>
      <p className="text-xs text-ink-400">{note}</p>
    </article>
  );
}
