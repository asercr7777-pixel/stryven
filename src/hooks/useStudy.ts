import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { playSound } from '../lib/sound';
import { todayStr } from '../store/defaults';
import { useStore } from '../store/useStore';
import { emitShadowAchievement } from '../lib/shadow/events';
import {
  addDaysToDateKey,
  calculateStudySessionXp,
  clampPomodoroMinutes,
  classifyStudyTaskDueState,
  clearActiveStudyTimer,
  computeNextRevisionDate,
  computePomodoroRemainingSeconds,
  computeStudyAnalytics,
  computeStudyElapsedSeconds,
  createDefaultStudySubjects,
  createIdleStudyTimerSnapshot,
  createUuidV4,
  DAILY_STUDY_XP_CAP,
  DEFAULT_STUDY_GOALS,
  loadActiveStudyTimer,
  MAX_STUDY_REVISIONS,
  MAX_STUDY_SUBJECTS,
  MAX_STUDY_TASKS,
  normalizeStudyGoals,
  normalizeStudyRevisionInput,
  normalizeStudySubjectInput,
  normalizeStudyTaskInput,
  pauseStudyTimerSnapshot,
  pickRecommendedNextFocus,
  readLocalStudyRevisions,
  readLocalStudySubjects,
  readLocalStudyTasks,
  reconcileStudyCollectionFromCloud,
  sanitizeOptionalDateKey,
  sanitizeStudyColor,
  sanitizeStudyPriority,
  saveActiveStudyTimer,
  startStudyTimerSnapshot,
  writeLocalStudyRevisions,
  writeLocalStudySubjects,
  writeLocalStudyTasks,
  type ActiveStudyTimerSnapshot,
  type StudyFocusRecommendation,
  type StudyGoals,
  type StudyPriority,
  type StudyRevision,
  type StudySubject,
  type StudyTask,
  type StudyTaskStatus,
  type StudyTimerMode,
} from '../lib/study';
import { isMissingSchemaError } from '../lib/progression';
import {
  enqueueSyncOp,
  isNetworkSyncError,
  markSyncOpFailure,
  readSyncQueue,
  removeSyncOp,
  reportDomainSync,
  SYNC_RETRY_REQUEST_EVENT,
} from '../lib/sync';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineDb';
import { toast } from '../components/ui/Toast';

export interface StudySubjectDraft {
  title: string;
  description?: string;
  priority?: StudyPriority;
  color?: string;
  weeklyTargetMinutes?: number;
  targetDate?: string | null;
}

export interface StudyTaskDraft {
  title: string;
  description?: string;
  subjectId?: string | null;
  priority?: StudyPriority;
  dueDate?: string | null;
  estimatedMinutes?: number;
}

export interface StudyRevisionDraft {
  topic: string;
  notes?: string;
  subjectId?: string | null;
  nextReviewDate?: string | null;
}

interface CloudSubjectRow {
  id: string;
  local_id?: string | null;
  title: string;
  description?: string | null;
  priority?: string | null;
  color?: string | null;
  weekly_target_minutes?: number | null;
  target_date?: string | null;
  archived?: boolean | null;
  sort_order?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
}

interface CloudTaskRow {
  id: string;
  subject_id: string | null;
  local_id?: string | null;
  title: string;
  description?: string | null;
  priority?: string | null;
  status?: string | null;
  due_date?: string | null;
  estimated_minutes?: number | null;
  completed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

interface CloudRevisionRow {
  id: string;
  subject_id: string | null;
  local_id?: string | null;
  topic: string;
  notes?: string | null;
  next_review_date: string;
  last_reviewed_at?: string | null;
  review_count?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
}

function isMissingStudySchema(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown };
  const code = typeof err.code === 'string' ? err.code.toLowerCase() : '';
  return (
    code === '42703' ||
    isMissingSchemaError(error, 'study_subjects') ||
    isMissingSchemaError(error, 'study_tasks') ||
    isMissingSchemaError(error, 'study_revisions')
  );
}

let missingStudySchemaUserId: string | null = null;

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function mapSubjectRow(row: CloudSubjectRow, idx: number): StudySubject {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    priority: sanitizeStudyPriority(row.priority),
    color: sanitizeStudyColor(row.color),
    weeklyTargetMinutes: Math.max(0, Number(row.weekly_target_minutes ?? 120) || 0),
    targetDate: sanitizeOptionalDateKey(row.target_date),
    archived: Boolean(row.archived),
    sortOrder: Number.isFinite(row.sort_order) ? Number(row.sort_order) : idx,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  };
}

function mapTaskRow(row: CloudTaskRow): StudyTask {
  return {
    id: row.id,
    localId: row.local_id ?? row.id,
    subjectId: row.subject_id ?? null,
    title: row.title,
    description: row.description ?? '',
    priority: sanitizeStudyPriority(row.priority),
    status: row.status === 'completed' ? 'completed' : 'pending',
    dueDate: sanitizeOptionalDateKey(row.due_date),
    estimatedMinutes: Math.max(5, Math.min(600, Number(row.estimated_minutes ?? 30) || 30)),
    completedAt: row.completed_at ? new Date(row.completed_at).getTime() : null,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  };
}

function mapRevisionRow(row: CloudRevisionRow): StudyRevision {
  return {
    id: row.id,
    localId: row.local_id ?? row.id,
    subjectId: row.subject_id ?? null,
    topic: row.topic,
    notes: row.notes ?? '',
    nextReviewDate: sanitizeOptionalDateKey(row.next_review_date) ?? todayStr(),
    lastReviewedAt: row.last_reviewed_at ? new Date(row.last_reviewed_at).getTime() : null,
    reviewCount: Math.max(0, Math.floor(Number(row.review_count ?? 0) || 0)),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  };
}

function sortSubjects(a: StudySubject, b: StudySubject): number {
  return a.sortOrder - b.sortOrder || a.createdAt - b.createdAt;
}

function sortTasks(a: StudyTask, b: StudyTask): number {
  if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
  const dueA = a.dueDate ?? '9999-12-31';
  const dueB = b.dueDate ?? '9999-12-31';
  if (dueA !== dueB) return dueA.localeCompare(dueB);
  const rank: Record<StudyPriority, number> = { high: 0, medium: 1, low: 2 };
  if (rank[a.priority] !== rank[b.priority]) return rank[a.priority] - rank[b.priority];
  return a.createdAt - b.createdAt;
}

function sortRevisions(a: StudyRevision, b: StudyRevision): number {
  return a.nextReviewDate.localeCompare(b.nextReviewDate) || a.createdAt - b.createdAt;
}

export function useStudy() {
  const { user } = useAuth();
  const { state, updateStudyGoals, completeStudySession } = useStore();
  const userId = user?.id ?? null;
  const scopeKey = userId ?? 'offline-hunter';

  const [subjects, setSubjects] = useState<StudySubject[]>(() => readLocalStudySubjects(scopeKey));
  const [tasks, setTasks] = useState<StudyTask[]>(() => readLocalStudyTasks(scopeKey));
  const [revisions, setRevisions] = useState<StudyRevision[]>(() => readLocalStudyRevisions(scopeKey));
  const [subjectsLoading, setSubjectsLoading] = useState(false);

  const [activeTimer, setActiveTimer] = useState<ActiveStudyTimerSnapshot>(
    () => loadActiveStudyTimer(scopeKey) ?? createIdleStudyTimerSnapshot(null),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => {
    const existing = loadActiveStudyTimer(scopeKey);
    if (existing?.subjectId) return existing.subjectId;
    const local = readLocalStudySubjects(scopeKey);
    return local.find((s) => !s.archived)?.id ?? '';
  });

  const subjectsRef = useRef(subjects);
  const tasksRef = useRef(tasks);
  const revisionsRef = useRef(revisions);
  subjectsRef.current = subjects;
  tasksRef.current = tasks;
  revisionsRef.current = revisions;

  const missingSchemaRef = useRef(Boolean(userId && missingStudySchemaUserId === userId));
  const pomodoroHandledKeyRef = useRef('');

  const idbHydratedScopeRef = useRef<string | null>(null);

  const updateStudySyncDomain = useCallback(
    (override?: { status?: 'saved' | 'local' | 'syncing' | 'offline' | 'pending' | 'error'; lastError?: string | null; detail?: string }) => {
      if (!isSupabaseConfigured() || !userId) {
        reportDomainSync('study', { status: 'local', detail: 'Local workspace · not cloud-synced', missingMigration: false, lastError: null });
        return;
      }
      if (missingSchemaRef.current) {
        reportDomainSync('study', {
          status: 'error',
          missingMigration: true,
          lastError: 'Database migration required for Study v3 cloud tables.',
          detail: 'Database migration required',
        });
        return;
      }
      const pendingStudyOps = readSyncQueue(userId).filter(
        (op) => op.kind === 'study_subject' || op.kind === 'study_task' || op.kind === 'study_revision' || op.kind === 'study_goals',
      );
      if (override?.status) {
        reportDomainSync('study', {
          missingMigration: false,
          lastError: override.lastError ?? null,
          detail: override.detail ?? (override.status === 'saved' ? 'Study workspace synced' : 'Sync update'),
          status: override.status,
          ...(override.status === 'saved' ? { lastSyncedAt: Date.now() } : {}),
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        reportDomainSync('study', {
          status: 'offline',
          missingMigration: false,
          detail: pendingStudyOps.length > 0 ? `Offline · ${pendingStudyOps.length} queued` : 'Offline',
        });
        return;
      }
      if (pendingStudyOps.length > 0) {
        const failedOp = pendingStudyOps.find((op) => Boolean(op.lastError));
        reportDomainSync('study', {
          status: failedOp ? 'error' : 'pending',
          missingMigration: false,
          lastError: failedOp?.lastError ?? null,
          detail: failedOp
            ? `${pendingStudyOps.length} queued Study change${pendingStudyOps.length === 1 ? '' : 's'} need attention`
            : `${pendingStudyOps.length} queued study change${pendingStudyOps.length === 1 ? '' : 's'}`,
        });
        return;
      }
      reportDomainSync('study', {
        status: 'saved',
        missingMigration: false,
        lastError: null,
        detail: 'Study workspace synced',
        lastSyncedAt: Date.now(),
      });
    },
    [userId],
  );

  const flushStudyQueue = useCallback(async () => {
    if (!isSupabaseConfigured() || !userId || missingSchemaRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      updateStudySyncDomain();
      return;
    }
    const queue = readSyncQueue(userId).filter(
      (op) => op.kind === 'study_subject' || op.kind === 'study_task' || op.kind === 'study_revision',
    );
    if (queue.length === 0) return;

    reportDomainSync('study', { status: 'syncing', detail: 'Syncing study changes…' });
    for (const op of queue) {
      const table =
        op.kind === 'study_subject' ? 'study_subjects' : op.kind === 'study_task' ? 'study_tasks' : 'study_revisions';
      let error: { code?: string; message?: string } | null = null;
      if (op.op === 'delete' && op.entityId) {
        const res = await supabase.from(table).delete().eq('id', op.entityId).eq('user_id', userId);
        error = res.error;
      } else if (op.op === 'update' && op.entityId) {
        const res = await supabase
          .from(table)
          .update(op.payload)
          .eq('id', op.entityId)
          .eq('user_id', userId);
        error = res.error;
      } else {
        const res = await supabase.from(table).upsert(op.payload, { onConflict: 'user_id,local_id' });
        error = res.error;
      }

      if (error) {
        if (isMissingStudySchema(error)) {
          missingSchemaRef.current = true;
          missingStudySchemaUserId = userId;
          updateStudySyncDomain();
          return;
        }
        if (isNetworkSyncError(error)) {
          markSyncOpFailure(userId, op.id, error.message ?? 'Network error');
          updateStudySyncDomain({ status: 'offline', lastError: error.message ?? 'Network error' });
          return;
        }
        // Keep rejected writes queued: removing a non-network failure here would
        // make the UI report a clean sync while the user's change exists only locally.
        const message = error.message ?? 'The server rejected this Study change.';
        markSyncOpFailure(userId, op.id, message);
        reportDomainSync('study', {
          status: 'error',
          lastError: message,
          detail: 'A Study change could not be saved. It remains queued for retry.',
        });
        return;
      }
      removeSyncOp(userId, op.id);
    }
    updateStudySyncDomain();
  }, [updateStudySyncDomain, userId]);

  const pullStudyWorkspaceFromCloud = useCallback(async () => {
    if (!isSupabaseConfigured() || !userId) return;
    if (missingSchemaRef.current || missingStudySchemaUserId === userId) {
      missingSchemaRef.current = true;
      updateStudySyncDomain();
      return;
    }
    setSubjectsLoading(true);
    try {
      await flushStudyQueue();
      const [subjRes, taskRes, revRes] = await Promise.all([
        supabase
          .from('study_subjects')
          .select('id, local_id, title, description, priority, color, weekly_target_minutes, target_date, archived, sort_order, created_at, updated_at')
          .eq('user_id', userId)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('study_tasks')
          .select('id, subject_id, local_id, title, description, priority, status, due_date, estimated_minutes, completed_at, created_at, updated_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
        supabase
          .from('study_revisions')
          .select('id, subject_id, local_id, topic, notes, next_review_date, last_reviewed_at, review_count, created_at, updated_at')
          .eq('user_id', userId)
          .order('next_review_date', { ascending: true }),
      ]);

      if (
        (subjRes.error && isMissingStudySchema(subjRes.error)) ||
        (taskRes.error && isMissingStudySchema(taskRes.error)) ||
        (revRes.error && isMissingStudySchema(revRes.error))
      ) {
        missingSchemaRef.current = true;
        missingStudySchemaUserId = userId;
        updateStudySyncDomain();
        return;
      }

      const queue = readSyncQueue(userId);

      if (!subjRes.error && Array.isArray(subjRes.data)) {
        const remoteSubjects = (subjRes.data as CloudSubjectRow[]).map(mapSubjectRow);
        const reconciledSubjects = reconcileStudyCollectionFromCloud(
          remoteSubjects,
          subjectsRef.current,
          queue.filter((op) => op.kind === 'study_subject'),
          sortSubjects,
        );
        setSubjects(reconciledSubjects);
        writeLocalStudySubjects(scopeKey, reconciledSubjects);
        setSelectedSubjectId((prev) => {
          if (reconciledSubjects.some((s) => s.id === prev && !s.archived)) return prev;
          return reconciledSubjects.find((s) => !s.archived)?.id ?? '';
        });
      }

      if (!taskRes.error && Array.isArray(taskRes.data)) {
        const remoteTasks = (taskRes.data as CloudTaskRow[]).map(mapTaskRow);
        const reconciledTasks = reconcileStudyCollectionFromCloud(
          remoteTasks,
          tasksRef.current,
          queue.filter((op) => op.kind === 'study_task'),
          sortTasks,
        );
        setTasks(reconciledTasks);
        writeLocalStudyTasks(scopeKey, reconciledTasks);
      }

      if (!revRes.error && Array.isArray(revRes.data)) {
        const remoteRevs = (revRes.data as CloudRevisionRow[]).map(mapRevisionRow);
        const reconciledRevs = reconcileStudyCollectionFromCloud(
          remoteRevs,
          revisionsRef.current,
          queue.filter((op) => op.kind === 'study_revision'),
          sortRevisions,
        );
        setRevisions(reconciledRevs);
        writeLocalStudyRevisions(scopeKey, reconciledRevs);
      }

      updateStudySyncDomain();
    } catch (err) {
      if (isNetworkSyncError(err)) {
        updateStudySyncDomain({ status: 'offline', lastError: 'Offline' });
      }
    } finally {
      setSubjectsLoading(false);
    }
  }, [flushStudyQueue, scopeKey, updateStudySyncDomain, userId]);

  useEffect(() => {
    let cancelled = false;
    idbHydratedScopeRef.current = null;
    missingSchemaRef.current = Boolean(userId && missingStudySchemaUserId === userId);
    const localSubjects = readLocalStudySubjects(scopeKey);
    const localTasks = readLocalStudyTasks(scopeKey);
    const localRevs = readLocalStudyRevisions(scopeKey);
    const localTimer = loadActiveStudyTimer(scopeKey) ?? createIdleStudyTimerSnapshot(null);

    setSubjects(localSubjects);
    setTasks(localTasks);
    setRevisions(localRevs);
    setActiveTimer(localTimer);
    setSelectedSubjectId(
      localTimer.subjectId ?? localSubjects.find((s) => !s.archived)?.id ?? '',
    );

    const hydrateStudyIdb = async () => {
      const snap = await loadOfflineSnapshot<{
        subjects?: StudySubject[];
        tasks?: StudyTask[];
        revisions?: StudyRevision[];
      }>(scopeKey, 'study');
      if (cancelled) return;
      idbHydratedScopeRef.current = scopeKey;
      if (snap?.data) {
        if (localSubjects.length === 0 && Array.isArray(snap.data.subjects) && snap.data.subjects.length > 0) {
          setSubjects(snap.data.subjects);
          writeLocalStudySubjects(scopeKey, snap.data.subjects);
          setSelectedSubjectId((prev) => prev || snap.data.subjects?.find((s) => !s.archived)?.id || '');
        }
        if (localTasks.length === 0 && Array.isArray(snap.data.tasks) && snap.data.tasks.length > 0) {
          setTasks(snap.data.tasks);
          writeLocalStudyTasks(scopeKey, snap.data.tasks);
        }
        if (localRevs.length === 0 && Array.isArray(snap.data.revisions) && snap.data.revisions.length > 0) {
          setRevisions(snap.data.revisions);
          writeLocalStudyRevisions(scopeKey, snap.data.revisions);
        }
      }
      if (!isSupabaseConfigured() || !userId) {
        updateStudySyncDomain();
        return;
      }
      void pullStudyWorkspaceFromCloud();
    };

    void hydrateStudyIdb();
    return () => {
      cancelled = true;
    };
  }, [pullStudyWorkspaceFromCloud, scopeKey, updateStudySyncDomain, userId]);

  useEffect(() => {
    if (idbHydratedScopeRef.current !== scopeKey) return;
    void saveOfflineSnapshot(scopeKey, 'study', { subjects, tasks, revisions }, null);
  }, [subjects, tasks, revisions, scopeKey]);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;
    const onTick = () => void pullStudyWorkspaceFromCloud();
    const onRetry = () => {
      missingSchemaRef.current = false;
      if (missingStudySchemaUserId === userId) missingStudySchemaUserId = null;
      void pullStudyWorkspaceFromCloud();
    };
    const onRealtime = (event: Event) => {
      const table = (event as CustomEvent<{ table?: string }>).detail?.table;
      if (
        table === 'study_subjects' ||
        table === 'study_tasks' ||
        table === 'study_revisions' ||
        table === 'study_goals'
      ) {
        void pullStudyWorkspaceFromCloud();
      }
    };
    window.addEventListener('stryven-cloud-sync-tick', onTick);
    window.addEventListener('stryven-realtime-domain', onRealtime);
    window.addEventListener(SYNC_RETRY_REQUEST_EVENT, onRetry);
    return () => {
      window.removeEventListener('stryven-cloud-sync-tick', onTick);
      window.removeEventListener('stryven-realtime-domain', onRealtime);
      window.removeEventListener(SYNC_RETRY_REQUEST_EVENT, onRetry);
    };
  }, [pullStudyWorkspaceFromCloud, userId]);

  useEffect(() => {
    if (activeTimer.status !== 'running') return;
    const tick = () => setNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeTimer.status]);

  const elapsedSeconds = useMemo(
    () => computeStudyElapsedSeconds(activeTimer, nowMs),
    [activeTimer, nowMs],
  );

  const remainingSeconds = useMemo(
    () => (activeTimer.mode === 'pomodoro' ? computePomodoroRemainingSeconds(activeTimer, elapsedSeconds) : 0),
    [activeTimer, elapsedSeconds],
  );

  const today = todayStr();
  const dailyStudyXpUsed = state.studyDailyXpDate === today ? (state.dailyStudyXp ?? 0) : 0;
  const remainingDailyStudyXp = Math.max(0, DAILY_STUDY_XP_CAP - dailyStudyXpUsed);
  const previewXpResult = useMemo(
    () =>
      calculateStudySessionXp({
        durationSeconds: activeTimer.phase === 'break' ? 0 : elapsedSeconds,
        todayStudyXp: dailyStudyXpUsed,
        todayTotalXp: state.dailyXp,
        dailyTotalXpCap: state.dailyCap,
      }),
    [activeTimer.phase, elapsedSeconds, dailyStudyXpUsed, state.dailyXp, state.dailyCap],
  );

  const goals: StudyGoals = useMemo(
    () => normalizeStudyGoals(state.studyGoals ?? DEFAULT_STUDY_GOALS),
    [state.studyGoals],
  );
  const sessions = useMemo(() => state.studySessions ?? [], [state.studySessions]);
  const activeSubjects = useMemo(() => subjects.filter((s) => !s.archived), [subjects]);

  const analytics = useMemo(
    () =>
      computeStudyAnalytics({
        subjects,
        sessions,
        tasks,
        revisions,
        goals,
        todayKey: today,
      }),
    [subjects, sessions, tasks, revisions, goals, today],
  );

  const recommendation = useMemo(
    () => pickRecommendedNextFocus({ subjects, tasks, revisions, todayKey: today }),
    [subjects, tasks, revisions, today],
  );

  const selectedSubject = useMemo(
    () =>
      subjects.find((s) => s.id === (activeTimer.status !== 'idle' ? activeTimer.subjectId : selectedSubjectId)) ?? null,
    [subjects, activeTimer.status, activeTimer.subjectId, selectedSubjectId],
  );

  // Automatic Pomodoro focus <-> break transition
  useEffect(() => {
    if (activeTimer.mode !== 'pomodoro' || activeTimer.status !== 'running') return;
    const targetMinutes =
      activeTimer.phase === 'break' ? activeTimer.pomodoroBreakMinutes : activeTimer.pomodoroFocusMinutes;
    const targetSeconds = Math.max(60, targetMinutes * 60);
    if (elapsedSeconds < targetSeconds) return;

    const handleKey = `${activeTimer.sessionId}:${activeTimer.phase}:${activeTimer.cyclesCompleted}`;
    if (pomodoroHandledKeyRef.current === handleKey) return;
    pomodoroHandledKeyRef.current = handleKey;

    const now = Date.now();
    if (activeTimer.phase === 'focus') {
      const matchedSubject = subjectsRef.current.find((s) => s.id === activeTimer.subjectId) ?? null;
      const result = completeStudySession({
        subjectId: matchedSubject?.id ?? null,
        subjectTitle: matchedSubject?.title ?? (activeTimer.taskTitle || 'Pomodoro Focus'),
        subjectColor: matchedSubject?.color,
        durationSeconds: elapsedSeconds,
        startedAt: activeTimer.initialStartedAt ?? now - elapsedSeconds * 1000,
        endedAt: now,
        notes: activeTimer.notes,
        localId: activeTimer.sessionId || createUuidV4(),
      });
      const breakSnapshot: ActiveStudyTimerSnapshot = {
        ...activeTimer,
        sessionId: createUuidV4(),
        status: 'running',
        phase: 'break',
        cyclesCompleted: activeTimer.cyclesCompleted + 1,
        accumulatedSeconds: 0,
        segmentStartedAt: now,
        initialStartedAt: now,
      };
      setActiveTimer(breakSnapshot);
      setNowMs(now);
      saveActiveStudyTimer(breakSnapshot, scopeKey);
      playSound('reward');
      toast({
        title: 'Pomodoro focus block complete',
        message: `${result.xpAwarded > 0 ? `+${result.xpAwarded} XP · ` : ''}Starting ${activeTimer.pomodoroBreakMinutes}m break.`,
        type: 'reward',
      });
    } else {
      const nextFocus: ActiveStudyTimerSnapshot = {
        ...activeTimer,
        sessionId: createUuidV4(),
        status: 'paused',
        phase: 'focus',
        accumulatedSeconds: 0,
        segmentStartedAt: null,
        initialStartedAt: null,
      };
      setActiveTimer(nextFocus);
      setNowMs(now);
      saveActiveStudyTimer(nextFocus, scopeKey);
      playSound('task');
      toast({
        title: 'Break complete',
        message: 'Ready when you are to resume your next focus block.',
        type: 'info',
      });
    }
  }, [activeTimer, completeStudySession, elapsedSeconds, scopeKey]);

  const mutateSubjectCloud = useCallback(
    async (op: 'create' | 'update' | 'delete', subjectId: string, payload: Record<string, unknown>) => {
      if (!isSupabaseConfigured() || !userId || missingSchemaRef.current) return;
      enqueueSyncOp(userId, {
        kind: 'study_subject',
        entityId: subjectId,
        op,
        payload,
      });
      updateStudySyncDomain();
      await flushStudyQueue();
    },
    [flushStudyQueue, updateStudySyncDomain, userId],
  );

  const mutateTaskCloud = useCallback(
    async (op: 'create' | 'update' | 'delete', taskId: string, payload: Record<string, unknown>) => {
      if (!isSupabaseConfigured() || !userId || missingSchemaRef.current) return;
      enqueueSyncOp(userId, {
        kind: 'study_task',
        entityId: taskId,
        op,
        payload,
      });
      updateStudySyncDomain();
      await flushStudyQueue();
    },
    [flushStudyQueue, updateStudySyncDomain, userId],
  );

  const mutateRevisionCloud = useCallback(
    async (op: 'create' | 'update' | 'delete', revId: string, payload: Record<string, unknown>) => {
      if (!isSupabaseConfigured() || !userId || missingSchemaRef.current) return;
      enqueueSyncOp(userId, {
        kind: 'study_revision',
        entityId: revId,
        op,
        payload,
      });
      updateStudySyncDomain();
      await flushStudyQueue();
    },
    [flushStudyQueue, updateStudySyncDomain, userId],
  );

  const addSubject = useCallback(
    async (input: StudySubjectDraft): Promise<{ ok: boolean; error?: string; subject?: StudySubject }> => {
      if (subjects.length >= MAX_STUDY_SUBJECTS) {
        return { ok: false, error: `Maximum ${MAX_STUDY_SUBJECTS} subjects allowed.` };
      }
      const normalized = normalizeStudySubjectInput(input);
      if (!normalized) return { ok: false, error: 'Please enter a valid subject title.' };
      if (subjects.some((s) => s.title.toLowerCase() === normalized.title.toLowerCase())) {
        return { ok: false, error: 'A subject with this name already exists.' };
      }

      const id = createUuidV4();
      const now = Date.now();
      const created: StudySubject = {
        id,
        title: normalized.title,
        description: normalized.description,
        priority: normalized.priority,
        color: normalized.color,
        weeklyTargetMinutes: normalized.weeklyTargetMinutes,
        targetDate: normalized.targetDate,
        archived: false,
        sortOrder: subjects.length,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...subjects, created];
      setSubjects(next);
      writeLocalStudySubjects(scopeKey, next);
      if (!selectedSubjectId) setSelectedSubjectId(created.id);

      await mutateSubjectCloud('create', id, {
        id,
        user_id: userId,
        local_id: id,
        title: created.title,
        description: created.description,
        priority: created.priority,
        color: created.color,
        weekly_target_minutes: created.weeklyTargetMinutes,
        target_date: created.targetDate,
        archived: false,
        sort_order: created.sortOrder,
        updated_at: new Date(now).toISOString(),
      });
      return { ok: true, subject: created };
    },
    [mutateSubjectCloud, scopeKey, selectedSubjectId, subjects, userId],
  );

  const seedStarterSubjects = useCallback(async () => {
    if (subjects.length > 0) return;
    const starters = createDefaultStudySubjects();
    setSubjects(starters);
    writeLocalStudySubjects(scopeKey, starters);
    setSelectedSubjectId(starters[0]?.id ?? '');
    for (const item of starters) {
      await mutateSubjectCloud('create', item.id, {
        id: item.id,
        user_id: userId,
        local_id: item.id,
        title: item.title,
        description: item.description,
        priority: item.priority,
        color: item.color,
        weekly_target_minutes: item.weeklyTargetMinutes,
        target_date: item.targetDate,
        archived: false,
        sort_order: item.sortOrder,
        updated_at: new Date(item.updatedAt).toISOString(),
      });
    }
    toast({ title: 'Starter subjects loaded', type: 'success' });
  }, [mutateSubjectCloud, scopeKey, subjects.length, userId]);

  const updateSubject = useCallback(
    async (
      subjectId: string,
      input: Partial<StudySubjectDraft> & { archived?: boolean },
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = subjects.find((s) => s.id === subjectId);
      if (!existing) return { ok: false, error: 'Subject not found.' };

      const normalized = normalizeStudySubjectInput({
        title: input.title ?? existing.title,
        description: input.description ?? existing.description,
        priority: input.priority ?? existing.priority,
        color: input.color ?? existing.color,
        weeklyTargetMinutes: input.weeklyTargetMinutes ?? existing.weeklyTargetMinutes,
        targetDate: input.targetDate !== undefined ? input.targetDate : existing.targetDate,
      });
      if (!normalized) return { ok: false, error: 'Please enter a valid subject title.' };
      if (subjects.some((s) => s.id !== subjectId && s.title.toLowerCase() === normalized.title.toLowerCase())) {
        return { ok: false, error: 'Another subject already uses this name.' };
      }

      const now = Date.now();
      const archived = input.archived !== undefined ? input.archived : existing.archived;
      const next = subjects.map((item) =>
        item.id === subjectId ? { ...item, ...normalized, archived, updatedAt: now } : item,
      );
      setSubjects(next);
      writeLocalStudySubjects(scopeKey, next);

      await mutateSubjectCloud('update', subjectId, {
        title: normalized.title,
        description: normalized.description,
        priority: normalized.priority,
        color: normalized.color,
        weekly_target_minutes: normalized.weeklyTargetMinutes,
        target_date: normalized.targetDate,
        archived,
        updated_at: new Date(now).toISOString(),
      });
      return { ok: true };
    },
    [mutateSubjectCloud, scopeKey, subjects],
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      const remaining = subjects.filter((s) => s.id !== subjectId);
      setSubjects(remaining);
      writeLocalStudySubjects(scopeKey, remaining);
      if (selectedSubjectId === subjectId) {
        setSelectedSubjectId(remaining.find((s) => !s.archived)?.id ?? '');
      }
      if (activeTimer.subjectId === subjectId) {
        const updated = { ...activeTimer, subjectId: remaining.find((s) => !s.archived)?.id ?? null };
        setActiveTimer(updated);
        saveActiveStudyTimer(updated, scopeKey);
      }
      await mutateSubjectCloud('delete', subjectId, {});
    },
    [activeTimer, mutateSubjectCloud, scopeKey, selectedSubjectId, subjects],
  );

  const addTask = useCallback(
    async (draft: StudyTaskDraft): Promise<{ ok: boolean; error?: string; task?: StudyTask }> => {
      if (tasks.length >= MAX_STUDY_TASKS) {
        return { ok: false, error: `Maximum ${MAX_STUDY_TASKS} study tasks allowed.` };
      }
      const normalized = normalizeStudyTaskInput(draft);
      if (!normalized) return { ok: false, error: 'Please enter a valid task title.' };

      const id = createUuidV4();
      const now = Date.now();
      const created: StudyTask = {
        id,
        localId: id,
        subjectId: normalized.subjectId,
        title: normalized.title,
        description: normalized.description,
        priority: normalized.priority,
        status: 'pending',
        dueDate: normalized.dueDate,
        estimatedMinutes: normalized.estimatedMinutes,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      const next = [created, ...tasks].sort(sortTasks);
      setTasks(next);
      writeLocalStudyTasks(scopeKey, next);

      await mutateTaskCloud('create', id, {
        id,
        user_id: userId,
        local_id: id,
        subject_id: created.subjectId && isUuid(created.subjectId) ? created.subjectId : null,
        title: created.title,
        description: created.description,
        priority: created.priority,
        status: 'pending',
        due_date: created.dueDate,
        estimated_minutes: created.estimatedMinutes,
        updated_at: new Date(now).toISOString(),
      });
      return { ok: true, task: created };
    },
    [mutateTaskCloud, scopeKey, tasks, userId],
  );

  const updateTask = useCallback(
    async (
      taskId: string,
      patch: Partial<StudyTaskDraft> & { status?: StudyTaskStatus },
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return { ok: false, error: 'Task not found.' };
      const normalized = normalizeStudyTaskInput({
        title: patch.title ?? existing.title,
        description: patch.description ?? existing.description,
        subjectId: patch.subjectId !== undefined ? patch.subjectId : existing.subjectId,
        priority: patch.priority ?? existing.priority,
        dueDate: patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
        estimatedMinutes: patch.estimatedMinutes ?? existing.estimatedMinutes,
      });
      if (!normalized) return { ok: false, error: 'Please enter a valid task title.' };

      const now = Date.now();
      const nextStatus: StudyTaskStatus = patch.status ?? existing.status;
      const completedAt =
        nextStatus === 'completed' ? (existing.completedAt ?? now) : null;

      const next = tasks
        .map((t) =>
          t.id === taskId ? { ...t, ...normalized, status: nextStatus, completedAt, updatedAt: now } : t,
        )
        .sort(sortTasks);
      setTasks(next);
      writeLocalStudyTasks(scopeKey, next);

      await mutateTaskCloud('update', taskId, {
        title: normalized.title,
        description: normalized.description,
        subject_id: normalized.subjectId && isUuid(normalized.subjectId) ? normalized.subjectId : null,
        priority: normalized.priority,
        due_date: normalized.dueDate,
        estimated_minutes: normalized.estimatedMinutes,
        status: nextStatus,
        completed_at: completedAt ? new Date(completedAt).toISOString() : null,
        updated_at: new Date(now).toISOString(),
      });
      return { ok: true };
    },
    [mutateTaskCloud, scopeKey, tasks],
  );

  const toggleTaskComplete = useCallback(
    async (taskId: string) => {
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;
      const nextStatus: StudyTaskStatus = existing.status === 'completed' ? 'pending' : 'completed';
      playSound('click');
      const res = await updateTask(taskId, { status: nextStatus });
      if (res.ok && nextStatus === 'completed') {
        const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
        emitShadowAchievement({
          userId,
          eventType: 'study_task_completed',
          sourceModule: 'study',
          recordId: existing.id,
          title: existing.title,
          deliveryStatus: isSupabaseConfigured() ? (isOnline ? 'confirmed' : 'queued') : 'local',
        });
      }
    },
    [tasks, updateTask, userId],
  );

  const rescheduleOverdueTasks = useCallback(async (): Promise<number> => {
    const overdue = tasks.filter((t) => classifyStudyTaskDueState(t, today) === 'overdue');
    if (overdue.length === 0) return 0;
    const now = Date.now();
    const overdueIds = new Set(overdue.map((t) => t.id));
    const next = tasks
      .map((t) => (overdueIds.has(t.id) ? { ...t, dueDate: today, updatedAt: now } : t))
      .sort(sortTasks);
    setTasks(next);
    writeLocalStudyTasks(scopeKey, next);

    for (const item of overdue) {
      await mutateTaskCloud('update', item.id, {
        due_date: today,
        updated_at: new Date(now).toISOString(),
      });
    }
    return overdue.length;
  }, [mutateTaskCloud, scopeKey, tasks, today]);

  const deleteTask = useCallback(
    async (taskId: string) => {
      const next = tasks.filter((t) => t.id !== taskId);
      setTasks(next);
      writeLocalStudyTasks(scopeKey, next);
      await mutateTaskCloud('delete', taskId, {});
    },
    [mutateTaskCloud, scopeKey, tasks],
  );

  const addRevision = useCallback(
    async (draft: StudyRevisionDraft): Promise<{ ok: boolean; error?: string; revision?: StudyRevision }> => {
      if (revisions.length >= MAX_STUDY_REVISIONS) {
        return { ok: false, error: `Maximum ${MAX_STUDY_REVISIONS} revision topics allowed.` };
      }
      const normalized = normalizeStudyRevisionInput({
        ...draft,
        defaultDateKey: addDaysToDateKey(today, 1),
      });
      if (!normalized) return { ok: false, error: 'Please enter a revision topic.' };

      const id = createUuidV4();
      const now = Date.now();
      const created: StudyRevision = {
        id,
        localId: id,
        subjectId: normalized.subjectId,
        topic: normalized.topic,
        notes: normalized.notes,
        nextReviewDate: normalized.nextReviewDate,
        lastReviewedAt: null,
        reviewCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...revisions, created].sort(sortRevisions);
      setRevisions(next);
      writeLocalStudyRevisions(scopeKey, next);

      await mutateRevisionCloud('create', id, {
        id,
        user_id: userId,
        local_id: id,
        subject_id: created.subjectId && isUuid(created.subjectId) ? created.subjectId : null,
        topic: created.topic,
        notes: created.notes,
        next_review_date: created.nextReviewDate,
        review_count: 0,
        updated_at: new Date(now).toISOString(),
      });
      return { ok: true, revision: created };
    },
    [mutateRevisionCloud, revisions, scopeKey, today, userId],
  );

  const updateRevision = useCallback(
    async (revisionId: string, patch: Partial<StudyRevisionDraft>): Promise<{ ok: boolean; error?: string }> => {
      const existing = revisions.find((r) => r.id === revisionId);
      if (!existing) return { ok: false, error: 'Revision topic not found.' };
      const normalized = normalizeStudyRevisionInput({
        topic: patch.topic ?? existing.topic,
        notes: patch.notes ?? existing.notes,
        subjectId: patch.subjectId !== undefined ? patch.subjectId : existing.subjectId,
        nextReviewDate: patch.nextReviewDate !== undefined ? patch.nextReviewDate : existing.nextReviewDate,
        defaultDateKey: existing.nextReviewDate,
      });
      if (!normalized) return { ok: false, error: 'Please enter a valid revision topic.' };

      const now = Date.now();
      const next = revisions
        .map((r) => (r.id === revisionId ? { ...r, ...normalized, updatedAt: now } : r))
        .sort(sortRevisions);
      setRevisions(next);
      writeLocalStudyRevisions(scopeKey, next);

      await mutateRevisionCloud('update', revisionId, {
        topic: normalized.topic,
        notes: normalized.notes,
        subject_id: normalized.subjectId && isUuid(normalized.subjectId) ? normalized.subjectId : null,
        next_review_date: normalized.nextReviewDate,
        updated_at: new Date(now).toISOString(),
      });
      return { ok: true };
    },
    [mutateRevisionCloud, revisions, scopeKey],
  );

  const markRevisionReviewed = useCallback(
    async (revisionId: string, customNextDate?: string | null) => {
      const existing = revisions.find((r) => r.id === revisionId);
      if (!existing) return;
      const now = Date.now();
      const nextCount = existing.reviewCount + 1;
      const nextDate = sanitizeOptionalDateKey(customNextDate) ?? computeNextRevisionDate(today, nextCount);
      const next = revisions
        .map((r) =>
          r.id === revisionId
            ? { ...r, reviewCount: nextCount, lastReviewedAt: now, nextReviewDate: nextDate, updatedAt: now }
            : r,
        )
        .sort(sortRevisions);
      setRevisions(next);
      writeLocalStudyRevisions(scopeKey, next);
      playSound('task');

      await mutateRevisionCloud('update', revisionId, {
        review_count: nextCount,
        last_reviewed_at: new Date(now).toISOString(),
        next_review_date: nextDate,
        updated_at: new Date(now).toISOString(),
      });
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      emitShadowAchievement({
        userId,
        eventType: 'study_revision_completed',
        sourceModule: 'study',
        recordId: `${existing.id}:r${nextCount}`,
        title: existing.topic,
        deliveryStatus: isSupabaseConfigured() ? (isOnline ? 'confirmed' : 'queued') : 'local',
        metadata: { reviewCount: nextCount },
      });
    },
    [mutateRevisionCloud, revisions, scopeKey, today, userId],
  );

  const deleteRevision = useCallback(
    async (revisionId: string) => {
      const next = revisions.filter((r) => r.id !== revisionId);
      setRevisions(next);
      writeLocalStudyRevisions(scopeKey, next);
      await mutateRevisionCloud('delete', revisionId, {});
    },
    [mutateRevisionCloud, revisions, scopeKey],
  );

  const startSession = useCallback(
    (subjectOverride?: StudySubject | null, taskOverride?: { id: string | null; title: string } | null) => {
      if (activeTimer.status === 'running') return;
      const targetSubjectId =
        subjectOverride !== undefined
          ? (subjectOverride?.id ?? null)
          : selectedSubjectId && subjects.some((s) => s.id === selectedSubjectId)
            ? selectedSubjectId
            : activeSubjects[0]?.id ?? null;
      if (targetSubjectId) setSelectedSubjectId(targetSubjectId);
      const now = Date.now();
      const sessionId = activeTimer.sessionId || createUuidV4();
      const nextSnapshot = startStudyTimerSnapshot(activeTimer, targetSubjectId, sessionId, now, taskOverride);
      setActiveTimer(nextSnapshot);
      setNowMs(now);
      saveActiveStudyTimer(nextSnapshot, scopeKey);
    },
    [activeSubjects, activeTimer, scopeKey, selectedSubjectId, subjects],
  );

  const startFocusForSubject = useCallback(
    (subject: StudySubject) => {
      setSelectedSubjectId(subject.id);
      if (activeTimer.status === 'running') {
        const updated: ActiveStudyTimerSnapshot = { ...activeTimer, subjectId: subject.id };
        setActiveTimer(updated);
        saveActiveStudyTimer(updated, scopeKey);
        return;
      }
      startSession(subject, null);
    },
    [activeTimer, scopeKey, startSession],
  );

  const startFocusForTask = useCallback(
    (task: StudyTask) => {
      const subj = task.subjectId ? subjects.find((s) => s.id === task.subjectId) ?? null : null;
      if (subj) setSelectedSubjectId(subj.id);
      if (activeTimer.status === 'running') {
        const updated: ActiveStudyTimerSnapshot = {
          ...activeTimer,
          subjectId: subj?.id ?? activeTimer.subjectId,
          taskId: task.id,
          taskTitle: task.title,
        };
        setActiveTimer(updated);
        saveActiveStudyTimer(updated, scopeKey);
        return;
      }
      startSession(subj, { id: task.id, title: task.title });
    },
    [activeTimer, scopeKey, startSession, subjects],
  );

  const startFocusFromRecommendation = useCallback(
    (rec: StudyFocusRecommendation | null) => {
      if (!rec) {
        startSession(null, null);
        return;
      }
      const subj = rec.subjectId ? subjects.find((s) => s.id === rec.subjectId) ?? null : null;
      if (rec.taskId) {
        startSession(subj, { id: rec.taskId, title: rec.title });
      } else {
        startSession(subj, null);
      }
    },
    [startSession, subjects],
  );

  const pauseSession = useCallback(() => {
    if (activeTimer.status !== 'running') return;
    const now = Date.now();
    const paused = pauseStudyTimerSnapshot(activeTimer, now);
    setActiveTimer(paused);
    setNowMs(now);
    saveActiveStudyTimer(paused, scopeKey);
  }, [activeTimer, scopeKey]);

  const resumeSession = useCallback(() => {
    if (activeTimer.status !== 'paused') return;
    const now = Date.now();
    const resumed = startStudyTimerSnapshot(
      activeTimer,
      activeTimer.subjectId,
      activeTimer.sessionId || createUuidV4(),
      now,
    );
    setActiveTimer(resumed);
    setNowMs(now);
    saveActiveStudyTimer(resumed, scopeKey);
  }, [activeTimer, scopeKey]);

  const updateActiveNotes = useCallback(
    (notes: string) => {
      const updated: ActiveStudyTimerSnapshot = { ...activeTimer, notes: notes.slice(0, 500) };
      setActiveTimer(updated);
      saveActiveStudyTimer(updated, scopeKey);
    },
    [activeTimer, scopeKey],
  );

  const updateActiveSubject = useCallback(
    (subject: StudySubject | null) => {
      const nextId = subject?.id ?? '';
      setSelectedSubjectId(nextId);
      const updated: ActiveStudyTimerSnapshot = {
        ...activeTimer,
        subjectId: nextId || null,
      };
      setActiveTimer(updated);
      if (activeTimer.status !== 'idle' || activeTimer.notes.trim() || activeTimer.taskId) {
        saveActiveStudyTimer(updated, scopeKey);
      }
    },
    [activeTimer, scopeKey],
  );

  const clearLinkedTask = useCallback(() => {
    const updated: ActiveStudyTimerSnapshot = {
      ...activeTimer,
      taskId: null,
      taskTitle: '',
    };
    setActiveTimer(updated);
    saveActiveStudyTimer(updated, scopeKey);
  }, [activeTimer, scopeKey]);

  const setTimerMode = useCallback(
    (mode: StudyTimerMode) => {
      if (activeTimer.status !== 'idle') return;
      const updated: ActiveStudyTimerSnapshot = {
        ...activeTimer,
        mode,
        phase: 'focus',
      };
      setActiveTimer(updated);
      saveActiveStudyTimer(updated, scopeKey);
    },
    [activeTimer, scopeKey],
  );

  const setPomodoroDurations = useCallback(
    (focusMinutes: number, breakMinutes: number) => {
      const updated: ActiveStudyTimerSnapshot = {
        ...activeTimer,
        pomodoroFocusMinutes: clampPomodoroMinutes(focusMinutes, 25, 90),
        pomodoroBreakMinutes: clampPomodoroMinutes(breakMinutes, 5, 30),
      };
      setActiveTimer(updated);
      saveActiveStudyTimer(updated, scopeKey);
    },
    [activeTimer, scopeKey],
  );

  const cancelSession = useCallback(() => {
    const idle = createIdleStudyTimerSnapshot(selectedSubjectId || null, {
      mode: activeTimer.mode,
      pomodoroFocusMinutes: activeTimer.pomodoroFocusMinutes,
      pomodoroBreakMinutes: activeTimer.pomodoroBreakMinutes,
    });
    setActiveTimer(idle);
    clearActiveStudyTimer(scopeKey);
  }, [activeTimer.mode, activeTimer.pomodoroBreakMinutes, activeTimer.pomodoroFocusMinutes, scopeKey, selectedSubjectId]);

  const finishSession = useCallback(() => {
    if (activeTimer.status === 'idle') {
      return { recorded: false, xpAwarded: 0, durationSeconds: 0, tooShort: true };
    }
    if (activeTimer.phase === 'break') {
      const resetFocus = createIdleStudyTimerSnapshot(selectedSubjectId || null, {
        mode: activeTimer.mode,
        pomodoroFocusMinutes: activeTimer.pomodoroFocusMinutes,
        pomodoroBreakMinutes: activeTimer.pomodoroBreakMinutes,
      });
      setActiveTimer(resetFocus);
      clearActiveStudyTimer(scopeKey);
      return { recorded: false, xpAwarded: 0, durationSeconds: 0, tooShort: false, skippedBreak: true };
    }
    const now = Date.now();
    const duration = computeStudyElapsedSeconds(activeTimer, now);
    if (duration < 60) {
      return { recorded: false, xpAwarded: 0, durationSeconds: duration, tooShort: true };
    }
    const matchedSubject = subjects.find((s) => s.id === activeTimer.subjectId) ?? null;
    const result = completeStudySession({
      subjectId: matchedSubject?.id ?? null,
      subjectTitle: matchedSubject?.title ?? (activeTimer.taskTitle || 'Unassigned Focus'),
      subjectColor: matchedSubject?.color,
      durationSeconds: duration,
      startedAt: activeTimer.initialStartedAt ?? now - duration * 1000,
      endedAt: now,
      notes: activeTimer.notes,
      localId: activeTimer.sessionId || createUuidV4(),
    });
    const idle = createIdleStudyTimerSnapshot(selectedSubjectId || null, {
      mode: activeTimer.mode,
      pomodoroFocusMinutes: activeTimer.pomodoroFocusMinutes,
      pomodoroBreakMinutes: activeTimer.pomodoroBreakMinutes,
    });
    setActiveTimer(idle);
    clearActiveStudyTimer(scopeKey);
    return {
      recorded: result.recorded,
      xpAwarded: result.xpAwarded,
      durationSeconds: duration,
      tooShort: false,
      dispatchPromise: result.dispatchPromise,
    };
  }, [activeTimer, completeStudySession, scopeKey, selectedSubjectId, subjects]);

  return {
    subjects,
    activeSubjects,
    subjectsLoading,
    selectedSubject,
    selectedSubjectId,
    setSelectedSubjectId,
    addSubject,
    seedStarterSubjects,
    updateSubject,
    deleteSubject,
    tasks,
    addTask,
    updateTask,
    toggleTaskComplete,
    rescheduleOverdueTasks,
    deleteTask,
    revisions,
    addRevision,
    updateRevision,
    markRevisionReviewed,
    deleteRevision,
    goals,
    updateStudyGoals,
    sessions,
    analytics,
    recommendation,
    activeTimer,
    elapsedSeconds,
    remainingSeconds,
    previewXp: previewXpResult.xpAwarded,
    previewQualifiesForXp: previewXpResult.qualifiesForXp,
    dailyStudyXpUsed,
    remainingDailyStudyXp,
    startSession,
    startFocusForSubject,
    startFocusForTask,
    startFocusFromRecommendation,
    pauseSession,
    resumeSession,
    updateActiveNotes,
    updateActiveSubject,
    clearLinkedTask,
    setTimerMode,
    setPomodoroDurations,
    cancelSession,
    finishSession,
  };
}
