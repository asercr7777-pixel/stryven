import { localDateString } from '../store/defaults';
import { getWeekKey } from './streak';

export const MAX_STUDY_SESSION_SECONDS = 28800; // 8 hours max single session
export const STUDY_XP_MIN_SECONDS = 300; // 5 minutes minimum for XP
export const STUDY_XP_PER_MINUTE = 3;
export const MAX_STUDY_XP_PER_SESSION = 180;
export const DAILY_STUDY_XP_CAP = 600;
export const MAX_DAILY_STUDY_SESSIONS = 12;
export const MAX_STUDY_SUBJECTS = 24;
export const MAX_STUDY_TASKS = 150;
export const MAX_STUDY_REVISIONS = 150;

export const STUDY_ACTIVE_TIMER_STORAGE_KEY = 'stryven-active-study-timer-v1';
export const STUDY_SUBJECTS_STORAGE_KEY = 'stryven-study-subjects-v1';
export const STUDY_TASKS_STORAGE_KEY = 'stryven-study-tasks-v1';
export const STUDY_REVISIONS_STORAGE_KEY = 'stryven-study-revisions-v1';

export type StudyPriority = 'low' | 'medium' | 'high';
export type StudyTaskStatus = 'pending' | 'completed';
export type StudyTimerMode = 'stopwatch' | 'pomodoro';
export type PomodoroPhase = 'focus' | 'break';

export const STUDY_SUBJECT_COLORS = [
  '#3975E8', // Electric Blue
  '#7545D9', // Deep Purple
  '#8C5CFF', // Bright Violet
  '#433A9E', // Deep Indigo
  '#2856B8', // Cobalt Blue
  '#5E7CE8', // Azure Steel
  '#A78BFA', // Sovereign Violet
  '#707991', // Muted Slate
] as const;

export interface StudySubject {
  id: string;
  title: string;
  description: string;
  priority: StudyPriority;
  color: string;
  weeklyTargetMinutes: number;
  targetDate: string | null;
  archived: boolean;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface StudyTask {
  id: string;
  localId: string;
  subjectId: string | null;
  title: string;
  description: string;
  priority: StudyPriority;
  status: StudyTaskStatus;
  dueDate: string | null;
  estimatedMinutes: number;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface StudyRevision {
  id: string;
  localId: string;
  subjectId: string | null;
  topic: string;
  notes: string;
  nextReviewDate: string;
  lastReviewedAt: number | null;
  reviewCount: number;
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
  taskId: string | null;
  taskTitle: string;
  status: 'idle' | 'running' | 'paused';
  mode: StudyTimerMode;
  phase: PomodoroPhase;
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  cyclesCompleted: number;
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
  tasksPendingCount: number;
  tasksCompletedCount: number;
  tasksOverdueCount: number;
  tasksDueTodayCount: number;
  revisionsDueCount: number;
  revisionsOverdueCount: number;
  totalReviewsCompleted: number;
}

export function studyActiveTimerStorageKey(scopeKey: string): string {
  return `${STUDY_ACTIVE_TIMER_STORAGE_KEY}:${scopeKey}`;
}

export function createIdleStudyTimerSnapshot(
  subjectId: string | null = null,
  overrides?: Partial<Pick<ActiveStudyTimerSnapshot, 'mode' | 'pomodoroFocusMinutes' | 'pomodoroBreakMinutes'>>,
): ActiveStudyTimerSnapshot {
  return {
    sessionId: '',
    subjectId,
    taskId: null,
    taskTitle: '',
    status: 'idle',
    mode: overrides?.mode ?? 'pomodoro',
    phase: 'focus',
    pomodoroFocusMinutes: clampPomodoroMinutes(overrides?.pomodoroFocusMinutes ?? 25, 25, 90),
    pomodoroBreakMinutes: clampPomodoroMinutes(overrides?.pomodoroBreakMinutes ?? 5, 5, 30),
    cyclesCompleted: 0,
    accumulatedSeconds: 0,
    segmentStartedAt: null,
    initialStartedAt: null,
    notes: '',
  };
}

export function clampPomodoroMinutes(raw: unknown, fallback = 25, max = 120): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(max, Math.round(num)));
}

export function sanitizeStudyColor(raw: string | null | undefined, fallback = STUDY_SUBJECT_COLORS[0]): string {
  const trimmed = (raw ?? '').trim();
  return /^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed : fallback;
}

export function sanitizeStudyPriority(raw: unknown): StudyPriority {
  if (raw === 'high' || raw === 'low' || raw === 'medium') return raw;
  return 'medium';
}

export function sanitizeOptionalDateKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export function normalizeStudySubjectInput(input: {
  title: string;
  description?: string;
  priority?: StudyPriority;
  color?: string;
  weeklyTargetMinutes?: number;
  targetDate?: string | null;
}): {
  title: string;
  description: string;
  priority: StudyPriority;
  color: string;
  weeklyTargetMinutes: number;
  targetDate: string | null;
} | null {
  const cleanTitle = input.title.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (cleanTitle.length < 1) return null;
  const rawTarget = Number(input.weeklyTargetMinutes ?? 120);
  const weeklyTargetMinutes = Number.isFinite(rawTarget)
    ? Math.max(0, Math.min(2400, Math.round(rawTarget)))
    : 120;
  return {
    title: cleanTitle,
    description: (input.description ?? '').trim().slice(0, 400),
    priority: sanitizeStudyPriority(input.priority),
    color: sanitizeStudyColor(input.color),
    weeklyTargetMinutes,
    targetDate: sanitizeOptionalDateKey(input.targetDate),
  };
}

export function normalizeStudyTaskInput(input: {
  title: string;
  description?: string;
  subjectId?: string | null;
  priority?: StudyPriority;
  dueDate?: string | null;
  estimatedMinutes?: number;
}): {
  title: string;
  description: string;
  subjectId: string | null;
  priority: StudyPriority;
  dueDate: string | null;
  estimatedMinutes: number;
} | null {
  const cleanTitle = input.title.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleanTitle) return null;
  const est = Number(input.estimatedMinutes ?? 30);
  return {
    title: cleanTitle,
    description: (input.description ?? '').trim().slice(0, 1000),
    subjectId: typeof input.subjectId === 'string' && input.subjectId.trim() ? input.subjectId.trim() : null,
    priority: sanitizeStudyPriority(input.priority),
    dueDate: sanitizeOptionalDateKey(input.dueDate),
    estimatedMinutes: Number.isFinite(est) ? Math.max(5, Math.min(600, Math.round(est))) : 30,
  };
}

export function normalizeStudyRevisionInput(input: {
  topic: string;
  notes?: string;
  subjectId?: string | null;
  nextReviewDate?: string | null;
  defaultDateKey: string;
}): {
  topic: string;
  notes: string;
  subjectId: string | null;
  nextReviewDate: string;
} | null {
  const cleanTopic = input.topic.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!cleanTopic) return null;
  return {
    topic: cleanTopic,
    notes: (input.notes ?? '').trim().slice(0, 1000),
    subjectId: typeof input.subjectId === 'string' && input.subjectId.trim() ? input.subjectId.trim() : null,
    nextReviewDate: sanitizeOptionalDateKey(input.nextReviewDate) ?? input.defaultDateKey,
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

export function computePomodoroRemainingSeconds(
  snapshot: ActiveStudyTimerSnapshot,
  elapsedSeconds: number,
): number {
  const targetMinutes =
    snapshot.phase === 'break' ? snapshot.pomodoroBreakMinutes : snapshot.pomodoroFocusMinutes;
  const targetSeconds = Math.max(60, targetMinutes * 60);
  return Math.max(0, targetSeconds - Math.max(0, elapsedSeconds));
}

export function startStudyTimerSnapshot(
  current: ActiveStudyTimerSnapshot,
  subjectId: string | null,
  sessionId: string,
  nowMs = Date.now(),
  task?: { id: string | null; title: string } | null,
): ActiveStudyTimerSnapshot {
  if (current.status === 'paused') {
    return {
      ...current,
      subjectId: subjectId !== undefined ? subjectId : current.subjectId,
      taskId: task !== undefined ? (task?.id ?? null) : current.taskId,
      taskTitle: task !== undefined ? (task?.title ?? '') : current.taskTitle,
      status: 'running',
      segmentStartedAt: nowMs,
      initialStartedAt: current.initialStartedAt ?? nowMs,
    };
  }
  if (current.status === 'running') return current;
  return {
    ...current,
    sessionId,
    subjectId,
    taskId: task !== undefined ? (task?.id ?? null) : current.taskId,
    taskTitle: task !== undefined ? (task?.title ?? '') : current.taskTitle,
    status: 'running',
    phase: current.phase ?? 'focus',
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
  if (
    snapshot.status === 'idle' &&
    snapshot.accumulatedSeconds === 0 &&
    !snapshot.notes.trim() &&
    !snapshot.taskId
  ) {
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
    const mode: StudyTimerMode = parsed.mode === 'stopwatch' ? 'stopwatch' : 'pomodoro';
    const phase: PomodoroPhase = parsed.phase === 'break' ? 'break' : 'focus';
    return {
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : '',
      subjectId: typeof parsed.subjectId === 'string' && parsed.subjectId ? parsed.subjectId : null,
      taskId: typeof parsed.taskId === 'string' && parsed.taskId ? parsed.taskId : null,
      taskTitle: typeof parsed.taskTitle === 'string' ? parsed.taskTitle.slice(0, 120) : '',
      status,
      mode,
      phase,
      pomodoroFocusMinutes: clampPomodoroMinutes(parsed.pomodoroFocusMinutes, 25, 90),
      pomodoroBreakMinutes: clampPomodoroMinutes(parsed.pomodoroBreakMinutes, 5, 30),
      cyclesCompleted:
        typeof parsed.cyclesCompleted === 'number' && Number.isFinite(parsed.cyclesCompleted)
          ? Math.max(0, Math.floor(parsed.cyclesCompleted))
          : 0,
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

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return localDateString(dt);
}

function shortDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export type StudyTaskDueBucket = 'completed' | 'overdue' | 'due_today' | 'upcoming' | 'unscheduled';

export function classifyStudyTaskDueState(task: StudyTask, todayKey: string): StudyTaskDueBucket {
  if (task.status === 'completed') return 'completed';
  if (!task.dueDate) return 'unscheduled';
  if (task.dueDate < todayKey) return 'overdue';
  if (task.dueDate === todayKey) return 'due_today';
  return 'upcoming';
}

export type StudyRevisionDueBucket = 'overdue' | 'due_today' | 'upcoming';

export function classifyStudyRevisionDueState(rev: StudyRevision, todayKey: string): StudyRevisionDueBucket {
  if (rev.nextReviewDate < todayKey) return 'overdue';
  if (rev.nextReviewDate === todayKey) return 'due_today';
  return 'upcoming';
}

export function computeNextRevisionDate(todayKey: string, nextReviewCount: number): string {
  const intervals = [1, 3, 7, 14, 30];
  const idx = Math.max(0, Math.min(intervals.length - 1, nextReviewCount - 1));
  return addDaysToDateKey(todayKey, intervals[idx]);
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

export interface StudyFocusRecommendation {
  kind: 'revision' | 'task' | 'subject';
  title: string;
  subtitle: string;
  subjectId: string | null;
  taskId?: string | null;
}

export function pickRecommendedNextFocus(params: {
  subjects: ReadonlyArray<StudySubject>;
  tasks: ReadonlyArray<StudyTask>;
  revisions: ReadonlyArray<StudyRevision>;
  todayKey: string;
}): StudyFocusRecommendation | null {
  const activeSubjects = params.subjects.filter((s) => !s.archived);
  const subjectMap = new Map(params.subjects.map((s) => [s.id, s]));

  const dueRevisions = params.revisions
    .filter((rev) => classifyStudyRevisionDueState(rev, params.todayKey) !== 'upcoming')
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  if (dueRevisions.length > 0) {
    const rev = dueRevisions[0];
    const subj = rev.subjectId ? subjectMap.get(rev.subjectId) : null;
    const isOverdue = rev.nextReviewDate < params.todayKey;
    return {
      kind: 'revision',
      title: rev.topic,
      subtitle: `${isOverdue ? 'Overdue review' : 'Due today'}${subj ? ` · ${subj.title}` : ''}`,
      subjectId: rev.subjectId,
    };
  }

  const priorityRank: Record<StudyPriority, number> = { high: 0, medium: 1, low: 2 };
  const pendingTasks = params.tasks
    .filter((t) => t.status === 'pending')
    .sort((a, b) => {
      const dueA = a.dueDate ?? '9999-12-31';
      const dueB = b.dueDate ?? '9999-12-31';
      const bucketScore = (t: StudyTask) => {
        const bkt = classifyStudyTaskDueState(t, params.todayKey);
        if (bkt === 'overdue') return 0;
        if (bkt === 'due_today') return 1;
        if (bkt === 'upcoming') return 2;
        return 3;
      };
      const diffBucket = bucketScore(a) - bucketScore(b);
      if (diffBucket !== 0) return diffBucket;
      if (priorityRank[a.priority] !== priorityRank[b.priority]) {
        return priorityRank[a.priority] - priorityRank[b.priority];
      }
      return dueA.localeCompare(dueB);
    });

  if (pendingTasks.length > 0) {
    const task = pendingTasks[0];
    const subj = task.subjectId ? subjectMap.get(task.subjectId) : null;
    const bkt = classifyStudyTaskDueState(task, params.todayKey);
    const label =
      bkt === 'overdue'
        ? 'Overdue task'
        : bkt === 'due_today'
          ? 'Due today'
          : `${task.priority.toUpperCase()} priority`;
    return {
      kind: 'task',
      title: task.title,
      subtitle: `${label} · ${task.estimatedMinutes}m est.${subj ? ` · ${subj.title}` : ''}`,
      subjectId: task.subjectId,
      taskId: task.id,
    };
  }

  const topSubject = [...activeSubjects].sort(
    (a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.sortOrder - b.sortOrder,
  )[0];
  if (topSubject) {
    return {
      kind: 'subject',
      title: topSubject.title,
      subtitle: `Weekly target ${topSubject.weeklyTargetMinutes}m · Ready for focus block`,
      subjectId: topSubject.id,
    };
  }

  return null;
}

export function computeStudyAnalytics(params: {
  subjects: ReadonlyArray<StudySubject>;
  sessions: ReadonlyArray<StudySession>;
  tasks?: ReadonlyArray<StudyTask>;
  revisions?: ReadonlyArray<StudyRevision>;
  goals: StudyGoals;
  todayKey: string;
}): StudyAnalytics {
  const { subjects, sessions, todayKey } = params;
  const tasks = params.tasks ?? [];
  const revisions = params.revisions ?? [];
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
      archived: subj.archived,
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
      archived: Boolean(liveSubject?.archived || (sess.subjectId && !liveSubject)),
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

  let tasksPendingCount = 0;
  let tasksCompletedCount = 0;
  let tasksOverdueCount = 0;
  let tasksDueTodayCount = 0;
  for (const t of tasks) {
    const bucket = classifyStudyTaskDueState(t, todayKey);
    if (bucket === 'completed') tasksCompletedCount += 1;
    else {
      tasksPendingCount += 1;
      if (bucket === 'overdue') tasksOverdueCount += 1;
      else if (bucket === 'due_today') tasksDueTodayCount += 1;
    }
  }

  let revisionsDueCount = 0;
  let revisionsOverdueCount = 0;
  let totalReviewsCompleted = 0;
  for (const rev of revisions) {
    totalReviewsCompleted += Math.max(0, rev.reviewCount || 0);
    const bucket = classifyStudyRevisionDueState(rev, todayKey);
    if (bucket === 'overdue') {
      revisionsOverdueCount += 1;
      revisionsDueCount += 1;
    } else if (bucket === 'due_today') {
      revisionsDueCount += 1;
    }
  }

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
    tasksPendingCount,
    tasksCompletedCount,
    tasksOverdueCount,
    tasksDueTodayCount,
    revisionsDueCount,
    revisionsOverdueCount,
    totalReviewsCompleted,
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
      id: '11111111-1111-4111-8111-111111111101',
      title: 'Deep Focus & Systems',
      description: 'Core technical execution, architecture study, and focused problem solving.',
      priority: 'high',
      color: STUDY_SUBJECT_COLORS[0],
      weeklyTargetMinutes: 180,
      targetDate: null,
      archived: false,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      title: 'Reading & Research',
      description: 'Primary source reading, structured note-taking, and synthesis.',
      priority: 'medium',
      color: STUDY_SUBJECT_COLORS[1],
      weeklyTargetMinutes: 120,
      targetDate: null,
      archived: false,
      sortOrder: 1,
      createdAt: now + 1,
      updatedAt: now + 1,
    },
  ];
}

function normalizeStoredSubject(item: Record<string, unknown>, idx: number): StudySubject {
  const now = Date.now();
  return {
    id: String(item.id),
    title: String(item.title).slice(0, 60),
    description: typeof item.description === 'string' ? item.description.slice(0, 400) : '',
    priority: sanitizeStudyPriority(item.priority),
    color: sanitizeStudyColor(typeof item.color === 'string' ? item.color : undefined),
    weeklyTargetMinutes: Math.max(0, Math.min(2400, Number(item.weeklyTargetMinutes) || 0)),
    targetDate: sanitizeOptionalDateKey(item.targetDate),
    archived: Boolean(item.archived),
    sortOrder: Number.isFinite(item.sortOrder) ? Number(item.sortOrder) : idx,
    createdAt: Number.isFinite(item.createdAt) ? Number(item.createdAt) : now,
    updatedAt: Number.isFinite(item.updatedAt) ? Number(item.updatedAt) : now,
  };
}

export function readLocalStudySubjects(scopeKey: string): StudySubject[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STUDY_SUBJECTS_STORAGE_KEY}:${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.title === 'string'),
      )
      .map(normalizeStoredSubject);
  } catch {
    return [];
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

export function readLocalStudyTasks(scopeKey: string): StudyTask[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STUDY_TASKS_STORAGE_KEY}:${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StudyTask =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string'),
    );
  } catch {
    return [];
  }
}

export function writeLocalStudyTasks(scopeKey: string, tasks: StudyTask[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STUDY_TASKS_STORAGE_KEY}:${scopeKey}`, JSON.stringify(tasks));
  } catch {
    /* ignore */
  }
}

export function readLocalStudyRevisions(scopeKey: string): StudyRevision[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STUDY_REVISIONS_STORAGE_KEY}:${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StudyRevision =>
        Boolean(item && typeof item.id === 'string' && typeof item.topic === 'string'),
    );
  } catch {
    return [];
  }
}

export function writeLocalStudyRevisions(scopeKey: string, revisions: StudyRevision[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STUDY_REVISIONS_STORAGE_KEY}:${scopeKey}`, JSON.stringify(revisions));
  } catch {
    /* ignore */
  }
}

export function loadActiveStudyTimer(scopeKey = 'offline-hunter'): ActiveStudyTimerSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(studyActiveTimerStorageKey(scopeKey)) ??
      window.localStorage.getItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseStudyTimerSnapshot(raw);
    if (parsed.status === 'idle' && parsed.accumulatedSeconds === 0 && !parsed.sessionId && !parsed.taskId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveStudyTimer(snapshot: ActiveStudyTimerSnapshot, scopeKey = 'offline-hunter'): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = serializeStudyTimerSnapshot(snapshot);
    const key = studyActiveTimerStorageKey(scopeKey);
    if (serialized === null) {
      window.localStorage.removeItem(key);
      window.localStorage.removeItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(key, serialized);
    }
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearActiveStudyTimer(scopeKey = 'offline-hunter'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(studyActiveTimerStorageKey(scopeKey));
    window.localStorage.removeItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function createUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function reconcileStudySessionsFromCloud(
  remoteSessions: ReadonlyArray<StudySession>,
  existingSessions: ReadonlyArray<StudySession>,
  pendingLocalIds: ReadonlySet<string>,
  todayKey: string,
): {
  studySessions: StudySession[];
  totalStudySeconds: number;
  studyDailyXpDate: string;
  dailyStudyXp: number;
} {
  const seenKeys = new Set<string>();
  const merged: StudySession[] = [];

  for (const session of remoteSessions) {
    seenKeys.add(session.id);
    if (session.localId) seenKeys.add(session.localId);
    merged.push(session);
  }

  for (const existing of existingSessions) {
    const localKey = existing.localId || existing.id;
    if (!pendingLocalIds.has(localKey)) continue;
    if (seenKeys.has(existing.id) || (localKey && seenKeys.has(localKey))) continue;
    seenKeys.add(existing.id);
    if (localKey) seenKeys.add(localKey);
    merged.push(existing);
  }

  merged.sort((a, b) => b.endedAt - a.endedAt);

  const totalStudySeconds = merged.reduce((sum, item) => sum + Math.max(0, item.durationSeconds), 0);
  const dailyStudyXp = merged
    .filter((item) => item.dateKey === todayKey)
    .reduce((sum, item) => sum + Math.max(0, item.xpAwarded), 0);

  return {
    studySessions: merged.slice(0, 500),
    totalStudySeconds,
    studyDailyXpDate: todayKey,
    dailyStudyXp,
  };
}

export interface PendingEntitySyncOp {
  entityId?: string;
  op?: 'create' | 'update' | 'delete';
}

export function reconcileStudyCollectionFromCloud<T extends { id: string }>(
  remoteItems: ReadonlyArray<T>,
  localItems: ReadonlyArray<T>,
  pendingOps: ReadonlyArray<PendingEntitySyncOp>,
  sortFn?: (a: T, b: T) => number,
): T[] {
  const pendingDeletes = new Set<string>();
  const pendingUpserts = new Set<string>();

  for (const op of pendingOps) {
    if (!op.entityId) continue;
    if (op.op === 'delete') {
      pendingDeletes.add(op.entityId);
      pendingUpserts.delete(op.entityId);
    } else if (op.op === 'create' || op.op === 'update') {
      pendingDeletes.delete(op.entityId);
      pendingUpserts.add(op.entityId);
    }
  }

  const localById = new Map<string, T>();
  for (const item of localItems) {
    if (item?.id) localById.set(item.id, item);
  }

  const seen = new Set<string>();
  const merged: T[] = [];

  for (const remote of remoteItems) {
    if (!remote?.id || seen.has(remote.id)) continue;
    if (pendingDeletes.has(remote.id)) continue;
    seen.add(remote.id);
    if (pendingUpserts.has(remote.id) && localById.has(remote.id)) {
      merged.push(localById.get(remote.id)!);
    } else {
      merged.push(remote);
    }
  }

  for (const local of localItems) {
    if (!local?.id || seen.has(local.id) || pendingDeletes.has(local.id)) continue;
    if (!pendingUpserts.has(local.id)) continue;
    seen.add(local.id);
    merged.push(local);
  }

  if (sortFn) {
    merged.sort(sortFn);
  }
  return merged;
}