import { localDateString } from '../store/defaults';
import { getWeekKey } from './streak';

export const MAX_STUDY_SESSION_SECONDS = 28800; // 8 hours max single session
export const STUDY_XP_MIN_SECONDS = 300; // 5 minutes minimum for XP
export const STUDY_XP_PER_MINUTE = 3;
export const MAX_STUDY_XP_PER_SESSION = 180;
export const DAILY_STUDY_XP_CAP = 600;
export const MAX_DAILY_STUDY_SESSIONS = 12;
export const MAX_STUDY_SUBJECTS = 24;
export const STUDY_ACTIVE_TIMER_STORAGE_KEY = 'stryven-active-study-timer-v1';
export const STUDY_SUBJECTS_STORAGE_KEY = 'stryven-study-subjects-v1';

export const STUDY_SUBJECT_COLORS = [
  '#38bdf8', // Frost Cyan
  '#f59e0b', // Forge Amber
  '#a78bfa', // Void Violet
  '#34d399', // Emerald
  '#f43f5e', // Crimson
  '#fbbf24', // Sovereign Gold
  '#60a5fa', // Nexus Blue
  '#fb7185', // Rose
] as const;

export interface StudySubject {
  id: string;
  title: string;
  color: string;
  weeklyTargetMinutes: number;
  createdAt: number;
  updatedAt: number;
}

export interface StudySession {
  id: string;
  localId: string;
  subjectId: string | null;
  subjectTitle: string;
  subjectColor: string;
  durationSeconds: number;
  startedAt: number;
  endedAt: number;
  dateKey: string;
  xpAwarded: number;
  notes: string;
}

export interface StudyGoals {
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
}

export const DEFAULT_STUDY_GOALS: StudyGoals = {
  dailyTargetMinutes: 60,
  weeklyTargetMinutes: 300,
};

export interface ActiveStudyTimerSnapshot {
  sessionId: string;
  subjectId: string | null;
  status: 'idle' | 'running' | 'paused';
  accumulatedSeconds: number;
  segmentStartedAt: number | null;
  initialStartedAt: number | null;
  notes: string;
}

export interface StudySubjectBreakdown {
  subjectId: string | null;
  title: string;
  color: string;
  totalMinutes: number;
  weeklyMinutes: number;
  weeklyTargetMinutes: number;
  goalPercent: number;
  sessionCount: number;
  sharePercent: number;
  archived: boolean;
}

export interface StudyDailyPoint {
  dateKey: string;
  label: string;
  minutes: number;
  sessions: number;
  xp: number;
  goalMet: boolean;
}

export interface StudyAnalytics {
  todayMinutes: number;
  weeklyMinutes: number;
  totalMinutes: number;
  totalHours: number;
  totalSessions: number;
  todaySessions: number;
  todayStudyXp: number;
  remainingStudyXpBudget: number;
  averageSessionMinutes: number;
  dailyGoalMinutes: number;
  weeklyGoalMinutes: number;
  dailyGoalPercent: number;
  weeklyGoalPercent: number;
  studyStreak: number;
  bestStudyStreak: number;
  consistency14dPercent: number;
  topSubject: StudySubjectBreakdown | null;
  subjectBreakdown: StudySubjectBreakdown[];
  dailySeries14d: StudyDailyPoint[];
}

export function createIdleStudyTimerSnapshot(subjectId: string | null = null): ActiveStudyTimerSnapshot {
  return {
    sessionId: '',
    subjectId,
    status: 'idle',
    accumulatedSeconds: 0,
    segmentStartedAt: null,
    initialStartedAt: null,
    notes: '',
  };
}

export function sanitizeStudyColor(raw: string | null | undefined, fallback = STUDY_SUBJECT_COLORS[0]): string {
  const trimmed = (raw ?? '').trim();
  return /^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed : fallback;
}

export function normalizeStudySubjectInput(input: {
  title: string;
  color?: string;
  weeklyTargetMinutes?: number;
}): { title: string; color: string; weeklyTargetMinutes: number } | null {
  const cleanTitle = input.title.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (cleanTitle.length < 1) return null;
  const rawTarget = Number(input.weeklyTargetMinutes ?? 120);
  const weeklyTargetMinutes = Number.isFinite(rawTarget)
    ? Math.max(0, Math.min(2400, Math.round(rawTarget)))
    : 120;
  return {
    title: cleanTitle,
    color: sanitizeStudyColor(input.color),
    weeklyTargetMinutes,
  };
}

export function normalizeStudyGoals(goals?: Partial<StudyGoals> | null): StudyGoals {
  const dailyRaw = Number(goals?.dailyTargetMinutes ?? DEFAULT_STUDY_GOALS.dailyTargetMinutes);
  const weeklyRaw = Number(goals?.weeklyTargetMinutes ?? DEFAULT_STUDY_GOALS.weeklyTargetMinutes);
  return {
    dailyTargetMinutes: Number.isFinite(dailyRaw)
      ? Math.max(5, Math.min(720, Math.round(dailyRaw)))
      : DEFAULT_STUDY_GOALS.dailyTargetMinutes,
    weeklyTargetMinutes: Number.isFinite(weeklyRaw)
      ? Math.max(15, Math.min(5040, Math.round(weeklyRaw)))
      : DEFAULT_STUDY_GOALS.weeklyTargetMinutes,
  };
}

export function computeStudyElapsedSeconds(
  snapshot: Pick<ActiveStudyTimerSnapshot, 'status' | 'accumulatedSeconds' | 'segmentStartedAt'>,
  nowMs = Date.now(),
): number {
  const base = Number.isFinite(snapshot.accumulatedSeconds)
    ? Math.max(0, Math.floor(snapshot.accumulatedSeconds))
    : 0;
  if (snapshot.status !== 'running' || snapshot.segmentStartedAt === null || !Number.isFinite(snapshot.segmentStartedAt)) {
    return Math.min(MAX_STUDY_SESSION_SECONDS, base);
  }
  const deltaSec = Math.max(0, Math.floor((nowMs - snapshot.segmentStartedAt) / 1000));
  return Math.min(MAX_STUDY_SESSION_SECONDS, base + deltaSec);
}

export function startStudyTimerSnapshot(
  current: ActiveStudyTimerSnapshot,
  subjectId: string | null,
  sessionId: string,
  nowMs = Date.now(),
): ActiveStudyTimerSnapshot {
  if (current.status === 'paused') {
    return {
      ...current,
      subjectId: subjectId ?? current.subjectId,
      status: 'running',
      segmentStartedAt: nowMs,
      initialStartedAt: current.initialStartedAt ?? nowMs,
    };
  }
  if (current.status === 'running') return current;
  return {
    sessionId,
    subjectId,
    status: 'running',
    accumulatedSeconds: 0,
    segmentStartedAt: nowMs,
    initialStartedAt: nowMs,
    notes: current.notes ?? '',
  };
}

export function pauseStudyTimerSnapshot(
  current: ActiveStudyTimerSnapshot,
  nowMs = Date.now(),
): ActiveStudyTimerSnapshot {
  if (current.status !== 'running') return current;
  return {
    ...current,
    status: 'paused',
    accumulatedSeconds: computeStudyElapsedSeconds(current, nowMs),
    segmentStartedAt: null,
  };
}

export function serializeStudyTimerSnapshot(snapshot: ActiveStudyTimerSnapshot): string | null {
  if (snapshot.status === 'idle' && snapshot.accumulatedSeconds === 0 && !snapshot.notes.trim()) {
    return null;
  }
  return JSON.stringify(snapshot);
}

export function parseStudyTimerSnapshot(raw: string | null): ActiveStudyTimerSnapshot {
  if (!raw) return createIdleStudyTimerSnapshot(null);
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const status =
      parsed.status === 'running' || parsed.status === 'paused' ? parsed.status : 'idle';
    return {
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : '',
      subjectId: typeof parsed.subjectId === 'string' && parsed.subjectId ? parsed.subjectId : null,
      status,
      accumulatedSeconds:
        typeof parsed.accumulatedSeconds === 'number' && Number.isFinite(parsed.accumulatedSeconds)
          ? Math.max(0, Math.min(MAX_STUDY_SESSION_SECONDS, Math.floor(parsed.accumulatedSeconds)))
          : 0,
      segmentStartedAt:
        typeof parsed.segmentStartedAt === 'number' && Number.isFinite(parsed.segmentStartedAt)
          ? parsed.segmentStartedAt
          : null,
      initialStartedAt:
        typeof parsed.initialStartedAt === 'number' && Number.isFinite(parsed.initialStartedAt)
          ? parsed.initialStartedAt
          : null,
      notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 500) : '',
    };
  } catch {
    return createIdleStudyTimerSnapshot(null);
  }
}

export function calculateStudySessionXp(params: {
  durationSeconds: number;
  todayStudyXp: number;
  todayTotalXp: number;
  dailyTotalXpCap?: number;
}): {
  xpAwarded: number;
  qualifiesForXp: boolean;
  cappedByStudyDailyLimit: boolean;
  cappedBySystemDailyLimit: boolean;
} {
  const duration = Number.isFinite(params.durationSeconds)
    ? Math.max(0, Math.min(MAX_STUDY_SESSION_SECONDS, Math.floor(params.durationSeconds)))
    : 0;

  if (duration < STUDY_XP_MIN_SECONDS) {
    return {
      xpAwarded: 0,
      qualifiesForXp: false,
      cappedByStudyDailyLimit: false,
      cappedBySystemDailyLimit: false,
    };
  }

  const rawSessionXp = Math.min(
    MAX_STUDY_XP_PER_SESSION,
    Math.floor(duration / 60) * STUDY_XP_PER_MINUTE,
  );
  const studyBudgetLeft = Math.max(0, DAILY_STUDY_XP_CAP - Math.max(0, Math.floor(params.todayStudyXp)));
  const dailyTotalCap = params.dailyTotalXpCap ?? 10000;
  const totalBudgetLeft = Math.max(0, dailyTotalCap - Math.max(0, Math.floor(params.todayTotalXp)));

  const xpAwarded = Math.max(0, Math.min(rawSessionXp, studyBudgetLeft, totalBudgetLeft));
  return {
    xpAwarded,
    qualifiesForXp: true,
    cappedByStudyDailyLimit: rawSessionXp > studyBudgetLeft,
    cappedBySystemDailyLimit: Math.min(rawSessionXp, studyBudgetLeft) > totalBudgetLeft,
  };
}

export function hasCompletedStudyLocalId(
  sessions: ReadonlyArray<Pick<StudySession, 'localId'>>,
  localId: string,
): boolean {
  if (!localId.trim()) return false;
  return sessions.some((s) => s.localId === localId);
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return localDateString(dt);
}

function shortDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function computeStudyStreaks(
  sessions: ReadonlyArray<StudySession>,
  todayKey: string,
): { current: number; best: number } {
  const activeDates = Array.from(
    new Set(
      sessions
        .filter((s) => s.durationSeconds >= 60 && /^\d{4}-\d{2}-\d{2}$/.test(s.dateKey))
        .map((s) => s.dateKey),
    ),
  ).sort();

  if (activeDates.length === 0) return { current: 0, best: 0 };

  let best = 1;
  let run = 1;
  for (let i = 1; i < activeDates.length; i++) {
    if (addDaysToDateKey(activeDates[i - 1], 1) === activeDates[i]) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  const activeSet = new Set(activeDates);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  let cursor = activeSet.has(todayKey) ? todayKey : activeSet.has(yesterdayKey) ? yesterdayKey : '';
  let current = 0;
  while (cursor && activeSet.has(cursor)) {
    current += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  return { current, best };
}

export function computeStudyAnalytics(params: {
  subjects: ReadonlyArray<StudySubject>;
  sessions: ReadonlyArray<StudySession>;
  goals: StudyGoals;
  todayKey: string;
}): StudyAnalytics {
  const { subjects, sessions, todayKey } = params;
  const goals = normalizeStudyGoals(params.goals);
  const currentWeek = getWeekKey(todayKey);

  let todaySeconds = 0;
  let weeklySeconds = 0;
  let totalSeconds = 0;
  let todaySessions = 0;
  let todayStudyXp = 0;

  const subjectMap = new Map<string, StudySubject>();
  for (const subj of subjects) subjectMap.set(subj.id, subj);

  const breakdownAgg = new Map<
    string,
    {
      subjectId: string | null;
      title: string;
      color: string;
      totalSeconds: number;
      weeklySeconds: number;
      sessionCount: number;
      weeklyTargetMinutes: number;
      archived: boolean;
    }
  >();

  for (const subj of subjects) {
    breakdownAgg.set(subj.id, {
      subjectId: subj.id,
      title: subj.title,
      color: subj.color,
      totalSeconds: 0,
      weeklySeconds: 0,
      sessionCount: 0,
      weeklyTargetMinutes: subj.weeklyTargetMinutes,
      archived: false,
    });
  }

  const byDate = new Map<string, { seconds: number; sessions: number; xp: number }>();

  for (const sess of sessions) {
    const dur = Math.max(0, Math.floor(sess.durationSeconds));
    totalSeconds += dur;
    const isToday = sess.dateKey === todayKey;
    const inThisWeek = getWeekKey(sess.dateKey) === currentWeek;

    if (isToday) {
      todaySeconds += dur;
      todaySessions += 1;
      todayStudyXp += Math.max(0, Math.floor(sess.xpAwarded));
    }
    if (inThisWeek) {
      weeklySeconds += dur;
    }

    const dayAgg = byDate.get(sess.dateKey) ?? { seconds: 0, sessions: 0, xp: 0 };
    dayAgg.seconds += dur;
    dayAgg.sessions += 1;
    dayAgg.xp += Math.max(0, Math.floor(sess.xpAwarded));
    byDate.set(sess.dateKey, dayAgg);

    const key = sess.subjectId ?? '__general__';
    const liveSubject = sess.subjectId ? subjectMap.get(sess.subjectId) : undefined;
    const existingAgg = breakdownAgg.get(key) ?? {
      subjectId: sess.subjectId,
      title: liveSubject?.title ?? (sess.subjectTitle || 'Unassigned Focus'),
      color: liveSubject?.color ?? (sess.subjectColor || STUDY_SUBJECT_COLORS[0]),
      totalSeconds: 0,
      weeklySeconds: 0,
      sessionCount: 0,
      weeklyTargetMinutes: liveSubject?.weeklyTargetMinutes ?? 0,
      archived: Boolean(sess.subjectId && !liveSubject),
    };
    existingAgg.totalSeconds += dur;
    if (inThisWeek) existingAgg.weeklySeconds += dur;
    existingAgg.sessionCount += 1;
    breakdownAgg.set(key, existingAgg);
  }

  const todayMinutes = Math.floor(todaySeconds / 60);
  const weeklyMinutes = Math.floor(weeklySeconds / 60);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.round((totalSeconds / 3600) * 10) / 10;
  const averageSessionMinutes = sessions.length > 0 ? Math.round(totalMinutes / sessions.length) : 0;

  const dailyGoalPercent = Math.min(100, Math.round((todayMinutes / goals.dailyTargetMinutes) * 100));
  const weeklyGoalPercent = Math.min(100, Math.round((weeklyMinutes / goals.weeklyTargetMinutes) * 100));

  const dailySeries14d: StudyDailyPoint[] = [];
  let activeDays14d = 0;
  for (let offset = 13; offset >= 0; offset--) {
    const dk = addDaysToDateKey(todayKey, -offset);
    const agg = byDate.get(dk);
    const mins = agg ? Math.round(agg.seconds / 60) : 0;
    if (mins > 0) activeDays14d += 1;
    dailySeries14d.push({
      dateKey: dk,
      label: shortDayLabel(dk),
      minutes: mins,
      sessions: agg?.sessions ?? 0,
      xp: agg?.xp ?? 0,
      goalMet: mins >= goals.dailyTargetMinutes,
    });
  }

  const subjectBreakdown: StudySubjectBreakdown[] = Array.from(breakdownAgg.values())
    .map((item) => {
      const subTotalMin = Math.round(item.totalSeconds / 60);
      const subWeeklyMin = Math.round(item.weeklySeconds / 60);
      const goalPercent =
        item.weeklyTargetMinutes > 0
          ? Math.min(100, Math.round((subWeeklyMin / item.weeklyTargetMinutes) * 100))
          : 0;
      const sharePercent =
        totalSeconds > 0 ? Math.round((item.totalSeconds / totalSeconds) * 100) : 0;
      return {
        subjectId: item.subjectId,
        title: item.title,
        color: item.color,
        totalMinutes: subTotalMin,
        weeklyMinutes: subWeeklyMin,
        weeklyTargetMinutes: item.weeklyTargetMinutes,
        goalPercent,
        sessionCount: item.sessionCount,
        sharePercent,
        archived: item.archived,
      };
    })
    .sort((a, b) => b.totalMinutes - a.totalMinutes || b.sessionCount - a.sessionCount);

  const streaks = computeStudyStreaks(sessions, todayKey);
  const topSubject = subjectBreakdown.find((s) => s.totalMinutes > 0) ?? null;

  return {
    todayMinutes,
    weeklyMinutes,
    totalMinutes,
    totalHours,
    totalSessions: sessions.length,
    todaySessions,
    todayStudyXp,
    remainingStudyXpBudget: Math.max(0, DAILY_STUDY_XP_CAP - todayStudyXp),
    averageSessionMinutes,
    dailyGoalMinutes: goals.dailyTargetMinutes,
    weeklyGoalMinutes: goals.weeklyTargetMinutes,
    dailyGoalPercent,
    weeklyGoalPercent,
    studyStreak: streaks.current,
    bestStudyStreak: streaks.best,
    consistency14dPercent: Math.round((activeDays14d / 14) * 100),
    topSubject,
    subjectBreakdown,
    dailySeries14d,
  };
}

export function formatStudyDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function createDefaultStudySubjects(): StudySubject[] {
  const now = Date.now();
  return [
    {
      id: 'subj-core-systems',
      title: 'Deep Focus & Systems',
      color: STUDY_SUBJECT_COLORS[0],
      weeklyTargetMinutes: 180,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'subj-reading-research',
      title: 'Reading & Research',
      color: STUDY_SUBJECT_COLORS[1],
      weeklyTargetMinutes: 120,
      createdAt: now + 1,
      updatedAt: now + 1,
    },
  ];
}

export function readLocalStudySubjects(scopeKey: string): StudySubject[] {
  if (typeof window === 'undefined') return createDefaultStudySubjects();
  try {
    const raw = window.localStorage.getItem(`${STUDY_SUBJECTS_STORAGE_KEY}:${scopeKey}`);
    if (!raw) {
      const defaults = createDefaultStudySubjects();
      window.localStorage.setItem(`${STUDY_SUBJECTS_STORAGE_KEY}:${scopeKey}`, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const defaults = createDefaultStudySubjects();
      window.localStorage.setItem(`${STUDY_SUBJECTS_STORAGE_KEY}:${scopeKey}`, JSON.stringify(defaults));
      return defaults;
    }
    return parsed.filter(
      (item): item is StudySubject =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string'),
    );
  } catch {
    return createDefaultStudySubjects();
  }
}

export function writeLocalStudySubjects(scopeKey: string, subjects: StudySubject[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STUDY_SUBJECTS_STORAGE_KEY}:${scopeKey}`, JSON.stringify(subjects));
  } catch {
    /* ignore storage quota errors */
  }
}

export function loadActiveStudyTimer(): ActiveStudyTimerSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseStudyTimerSnapshot(raw);
    if (parsed.status === 'idle' && parsed.accumulatedSeconds === 0 && !parsed.sessionId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveStudyTimer(snapshot: ActiveStudyTimerSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = serializeStudyTimerSnapshot(snapshot);
    if (serialized === null) {
      window.localStorage.removeItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(STUDY_ACTIVE_TIMER_STORAGE_KEY, serialized);
    }
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearActiveStudyTimer(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

