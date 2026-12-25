import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { useStore } from '../store/useStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { playSound } from '../lib/sound';
import {
  clampSetsCount,
  computeElapsedSeconds,
  isMissingSchemaError,
  MAX_WORKOUT_SESSION_SECONDS,
  sanitizeMediaUrl,
} from '../lib/progression';
import { getWorkoutSessionDispatchFeedback } from '../lib/progressionDispatch';
import {
  canClaimLegacyWorkoutData,
  clampWorkoutDayIndex,
  getAdjacentWorkoutDayIndex,
  getWorkoutDayBoundary,
  parseWorkoutSessionState,
  reconcileWorkoutHistoryFromCloud,
  serializeWorkoutSessionState,
} from '../lib/trainingNavigation';
import {
  enqueueSyncOp,
  isNetworkSyncError,
  readSyncQueue,
  removeSyncOpsByKind,
  reportDomainSync,
  resolveLwwTimestamp,
} from '../lib/sync';
import { shouldPreferCloudWorkoutPlan } from '../lib/workoutPlanSync';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineDb';
import { toast } from '../components/ui/Toast';
import type { Day, Exercise, ExerciseDraft, Section, WorkoutHistoryEntry } from '../components/training/types';

export const WORKOUT_HISTORY_KEY = 'stryven-workout-history-v1';
const PLAN_KEY_PREFIX = 'stryven-six-day-workout-v1';
const PLAN_META_PREFIX = 'stryven-six-day-workout-meta-v1';
const DATE_KEY_PREFIX = 'stryven-six-day-workout-date-v1';
const ACTIVE_SESSION_KEY_PREFIX = 'stryven-active-workout-session-v1';
const ALLOWED_EXERCISE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const SEED_NAMES = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6'];

function scopedKey(prefix: string, scopeKey: string): string {
  return `${prefix}:${scopeKey}`;
}

function initialDays(): Day[] {
  return SEED_NAMES.map((name, i) => ({ id: `day-${i + 1}`, name, exercises: [] }));
}

function sanitizeDaysList(raw: unknown): Day[] {
  if (!Array.isArray(raw) || raw.length !== 6) return initialDays();
  const placeholders = new Set(['Dynamic Stretching', 'Main Strength Exercise', 'Plyometric Drill']);
  return raw.map((day, idx) => ({
    id: typeof day?.id === 'string' && day.id ? day.id : `day-${idx + 1}`,
    name: typeof day?.name === 'string' && day.name.trim() ? day.name.slice(0, 80) : SEED_NAMES[idx],
    exercises: Array.isArray(day?.exercises)
      ? day.exercises.filter((exercise: Exercise) => exercise && !placeholders.has(exercise.name))
      : [],
  }));
}

function loadScopedDays(scopeKey: string): Day[] {
  try {
    const raw = localStorage.getItem(scopedKey(PLAN_KEY_PREFIX, scopeKey));
    if (raw) {
      return sanitizeDaysList(JSON.parse(raw));
    }
    const legacyRaw = localStorage.getItem(PLAN_KEY_PREFIX);
    if (legacyRaw && canClaimLegacyWorkoutData(localStorage, scopeKey)) {
      const migrated = sanitizeDaysList(JSON.parse(legacyRaw));
      localStorage.setItem(scopedKey(PLAN_KEY_PREFIX, scopeKey), JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    return initialDays();
  }
  return initialDays();
}

function saveScopedDays(scopeKey: string, days: Day[], updatedAtMs: number): void {
  try {
    localStorage.setItem(scopedKey(PLAN_KEY_PREFIX, scopeKey), JSON.stringify(days));
    localStorage.setItem(scopedKey(PLAN_META_PREFIX, scopeKey), String(updatedAtMs));
  } catch {
    /* ignore storage failures */
  }
}

function readPlanLocalUpdatedAt(scopeKey: string): number {
  try {
    const raw = localStorage.getItem(scopedKey(PLAN_META_PREFIX, scopeKey));
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function loadScopedHistory(scopeKey: string): WorkoutHistoryEntry[] {
  try {
    const raw = localStorage.getItem(scopedKey(WORKOUT_HISTORY_KEY, scopeKey));
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
    const legacyRaw = localStorage.getItem(WORKOUT_HISTORY_KEY);
    if (legacyRaw && canClaimLegacyWorkoutData(localStorage, scopeKey)) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) {
        localStorage.setItem(scopedKey(WORKOUT_HISTORY_KEY, scopeKey), JSON.stringify(parsed));
        return parsed;
      }
    }
    return [];
  } catch {
    return [];
  }
}

function saveScopedHistory(scopeKey: string, entries: WorkoutHistoryEntry[]): void {
  try {
    localStorage.setItem(scopedKey(WORKOUT_HISTORY_KEY, scopeKey), JSON.stringify(entries));
  } catch {
    /* ignore */
  }
}

function loadActiveSession(scopeKey: string) {
  try {
    return parseWorkoutSessionState(localStorage.getItem(scopedKey(ACTIVE_SESSION_KEY_PREFIX, scopeKey)), 6);
  } catch {
    return { active: 0, elapsed: 0, startedAt: null, running: false, restUntil: null };
  }
}

function hasStoredWorkoutDays(scopeKey: string): boolean {
  try {
    return Boolean(localStorage.getItem(scopedKey(PLAN_KEY_PREFIX, scopeKey)));
  } catch {
    return false;
  }
}

function hasStoredWorkoutHistory(scopeKey: string): boolean {
  try {
    return Boolean(localStorage.getItem(scopedKey(WORKOUT_HISTORY_KEY, scopeKey)));
  } catch {
    return false;
  }
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayKey(timestamp: number) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function serializeCloudDays(days: Day[]) {
  return days.map((day, index) => ({
    dayNumber: index + 1,
    name: day.name,
    exercises: day.exercises.map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      sets: exercise.sets,
      reps: exercise.reps,
      section: exercise.section,
      image: exercise.image ?? null,
    })),
  }));
}

function hydrateCloudDays(
  saved: unknown,
  library: Map<string, { id: string; name?: string | null; category?: string | null }>,
  existingDays: Day[],
): Day[] {
  if (!Array.isArray(saved)) return existingDays;
  return SEED_NAMES.map((fallback, index) => {
    const raw =
      (saved as Record<string, unknown>[]).find((item) => Number(item.dayNumber) === index + 1) ??
      (saved as Record<string, unknown>[])[index];
    if (!raw) return { id: `day-${index + 1}`, name: fallback, exercises: [] };
    const existingDay = existingDays[index];
    const existingExMap = new Map((existingDay?.exercises ?? []).map((ex) => [ex.id, ex]));
    const entries = Array.isArray(raw.exercises) ? (raw.exercises as Record<string, unknown>[]) : [];
    const exercises: Exercise[] = entries.flatMap((entry, exerciseIndex) => {
      const exerciseId = typeof entry.exerciseId === 'string' ? entry.exerciseId : '';
      const libraryExercise = exerciseId ? library.get(exerciseId) : undefined;
      const name = (typeof entry.name === 'string' ? entry.name : libraryExercise?.name ?? '').trim();
      if (!name) return [];
      const id = typeof entry.id === 'string' ? entry.id : `cloud-${exerciseId || `${index}-${exerciseIndex}`}`;
      const existing = existingExMap.get(id);
      const sectionValue = String(entry.section ?? libraryExercise?.category ?? 'main').toLowerCase();
      const section: Section =
        sectionValue === 'stretching' ? 'stretching' : sectionValue === 'plyometric' ? 'plyometric' : 'main';
      const sets = Number(entry.sets);
      return [
        {
          id,
          name,
          sets: Number.isFinite(sets) ? Math.max(1, Math.min(50, Math.floor(sets))) : 3,
          reps: String(entry.repTarget ?? entry.reps ?? '8-12'),
          section,
          image: typeof entry.image === 'string' && entry.image ? entry.image : undefined,
          done: existing?.done ?? false,
          completedSets: existing?.completedSets ?? 0,
          actualReps: existing?.actualReps ?? '',
        },
      ];
    });
    return {
      id: `day-${index + 1}`,
      name: String(raw.name || fallback).slice(0, 80),
      exercises,
    };
  });
}

export function useWorkoutSplit() {
  const { saveWorkoutSession } = useStore();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const scopeKey = userId ?? 'offline-hunter';

  const finishingRef = useRef(false);
  const dayTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeRef = useRef(0);
  const savePlanTimeoutRef = useRef<number | null>(null);
  const pendingPlanFlushRef = useRef<{ days: Day[]; userId: string; updatedIso: string } | null>(null);
  const dirtyLocalPlanRef = useRef(false);
  const cloudSyncReadyRef = useRef(false);

  const [days, setDays] = useState<Day[]>(() => loadScopedDays(scopeKey));
  const [savedSession] = useState(() => loadActiveSession(scopeKey));
  const [active, setActive] = useState(savedSession.active);
  const [editingDay, setEditingDay] = useState(false);
  const [dayName, setDayName] = useState('');
  const [exerciseDraft, setExerciseDraft] = useState<ExerciseDraft | null>(null);
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>(() => loadScopedHistory(scopeKey));
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const initialTimerRunning = Boolean(savedSession.running && savedSession.startedAt !== null);
  const initialRestUntil =
    typeof savedSession.restUntil === 'number' && savedSession.restUntil > Date.now()
      ? savedSession.restUntil
      : null;
  const initialRestRemaining = initialRestUntil
    ? Math.max(0, Math.ceil((initialRestUntil - Date.now()) / 1000))
    : 0;
  const [running, setRunning] = useState(initialTimerRunning);
  const [elapsed, setElapsed] = useState(() =>
    initialTimerRunning && savedSession.startedAt !== null
      ? computeElapsedSeconds(savedSession.startedAt, savedSession.elapsed, true)
      : savedSession.elapsed,
  );
  const [startedAt, setStartedAt] = useState<number | null>(savedSession.startedAt);
  const [restDuration, setRestDuration] = useState(60);
  const [restRemaining, setRestRemaining] = useState(initialRestRemaining);
  const [restRunning, setRestRunning] = useState(initialRestRemaining > 0);
  const [restUntil, setRestUntil] = useState<number | null>(initialRestRemaining > 0 ? initialRestUntil : null);
  const idbHydratedScopeRef = useRef<string | null>(null);
  const daysRef = useRef(days);
  const historyRef = useRef(history);
  daysRef.current = days;
  historyRef.current = history;

  const pushPlanToCloud = useCallback(
    async (targetDays: Day[], targetUserId: string, updatedIso: string) => {
      if (!isSupabaseConfigured()) return;
      const cloudDays = serializeCloudDays(targetDays);
      enqueueSyncOp(targetUserId, {
        kind: 'workout_plan',
        payload: { days: cloudDays, updatedAt: updatedIso },
      });

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        reportDomainSync('workout', { status: 'offline', detail: 'Offline · workout split queued' });
        return;
      }

      reportDomainSync('workout', { status: 'syncing', detail: 'Syncing training split…', lastError: null });
      const { error } = await supabase
        .from('workout_plans')
        .upsert({ user_id: targetUserId, days: cloudDays, updated_at: updatedIso }, { onConflict: 'user_id' });

      if (!error) {
        dirtyLocalPlanRef.current = false;
        removeSyncOpsByKind(targetUserId, 'workout_plan');
        reportDomainSync('workout', {
          status: 'saved',
          lastError: null,
          detail: 'Training split synced',
          lastSyncedAt: Date.now(),
        });
      } else if (isMissingSchemaError(error, 'workout_plans')) {
        reportDomainSync('workout', {
          status: 'error',
          missingMigration: true,
          lastError: 'Workout plans table missing from database',
          detail: 'Database migration required for training split',
        });
      } else if (isNetworkSyncError(error)) {
        reportDomainSync('workout', {
          status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          lastError: 'Network unavailable while saving workout split',
          detail: 'Network error · workout split queued',
        });
      } else {
        console.error('[training] six-day plan cloud sync failed:', error);
        reportDomainSync('workout', {
          status: 'error',
          lastError: error.message || 'Workout split sync failed',
          detail: error.message || 'Workout split sync failed',
        });
      }
    },
    [],
  );

  const pullPlanAndHistoryFromCloud = useCallback(
    async (targetUserId: string) => {
      if (!isSupabaseConfigured()) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      // Flush queued workout plan edits first if any
      const queuedPlan = readSyncQueue(targetUserId).find((op) => op.kind === 'workout_plan');
      if (queuedPlan) {
        const { error: flushErr } = await supabase.from('workout_plans').upsert(
          {
            user_id: targetUserId,
            days: queuedPlan.payload.days,
            updated_at:
              typeof queuedPlan.payload.updatedAt === 'string'
                ? queuedPlan.payload.updatedAt
                : new Date().toISOString(),
          },
          { onConflict: 'user_id' },
        );
        if (!flushErr) {
          removeSyncOpsByKind(targetUserId, 'workout_plan');
          dirtyLocalPlanRef.current = false;
        }
      }

      try {
        let planQuery = await supabase
          .from('workout_plans')
          .select('days, updated_at')
          .eq('user_id', targetUserId)
          .maybeSingle();

        if (planQuery.error && /updated_at/i.test(String(planQuery.error.message || ''))) {
          const fallbackQuery = await supabase
            .from('workout_plans')
            .select('days')
            .eq('user_id', targetUserId)
            .maybeSingle();
          planQuery = {
            ...fallbackQuery,
            data: fallbackQuery.data ? { days: fallbackQuery.data.days, updated_at: null } : null,
          } as typeof planQuery;
        }

        const [libraryResult, historyResult] = await Promise.all([
          supabase.from('syrox_user_exercises').select('id,name,category').eq('user_id', targetUserId),
          supabase
            .from('workout_sessions')
            .select('id,started_at,ended_at,completed_at,duration_seconds,exercises_completed,metadata')
            .eq('user_id', targetUserId)
            .eq('workout_type', 'custom')
            .order('completed_at', { ascending: false })
            .limit(100),
        ]);

        if (!planQuery.error && planQuery.data) {
          let saved: unknown = planQuery.data.days;
          if (typeof saved === 'string') {
            try {
              saved = JSON.parse(saved);
            } catch {
              saved = [];
            }
          }
          const localUpdatedAt = readPlanLocalUpdatedAt(targetUserId);
          const remoteUpdatedAt = (planQuery.data as { updated_at?: string | null }).updated_at;
          const remoteTs = remoteUpdatedAt ? Date.parse(remoteUpdatedAt) : 0;
          const winner = resolveLwwTimestamp(localUpdatedAt, remoteUpdatedAt);
          const localCurrent = loadScopedDays(targetUserId);
          const hasPendingPlanOp = readSyncQueue(targetUserId).some((op) => op.kind === 'workout_plan');
          const cloudWins = shouldPreferCloudWorkoutPlan({
            cloudHasRecord: Array.isArray(saved),
            localHasContent: localCurrent.some((day) => day.exercises.length > 0),
            cloudUpdatedAt: Number.isFinite(remoteTs) ? remoteTs : 0,
            localUpdatedAt,
          });

          if (Array.isArray(saved) && cloudWins && (!hasPendingPlanOp && !dirtyLocalPlanRef.current || winner === 'remote')) {
            const library = new Map((libraryResult.data ?? []).map((row) => [row.id, row]));
            const restored = hydrateCloudDays(saved, library, localCurrent);
            saveScopedDays(targetUserId, restored, Number.isFinite(remoteTs) && remoteTs > 0 ? remoteTs : Date.now());
            setDays(restored);
          }
        }

        if (!historyResult.error && Array.isArray(historyResult.data)) {
          const restoredHistory: WorkoutHistoryEntry[] = historyResult.data.flatMap((row) => {
            const metadata =
              row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {};
            if (typeof metadata.dayName !== 'string' || typeof metadata.dayId !== 'string') return [];
            const startedAtValue =
              typeof row.started_at === 'string' ? new Date(row.started_at).getTime() : Number(metadata.startedAt);
            const completedAtValue =
              typeof row.ended_at === 'string' ? new Date(row.ended_at).getTime() : new Date(row.completed_at).getTime();
            const durationSeconds = Number(row.duration_seconds) || 0;
            const exerciseResults = Array.isArray(metadata.exerciseResults)
              ? (metadata.exerciseResults as WorkoutHistoryEntry['exerciseResults'])
              : [];
            return [
              {
                id: typeof metadata.localId === 'string' ? metadata.localId : row.id,
                dayId: metadata.dayId,
                dayName: metadata.dayName,
                startedAt: Number.isFinite(startedAtValue) ? startedAtValue : completedAtValue - durationSeconds * 1000,
                completedAt: Number.isFinite(completedAtValue) ? completedAtValue : Date.now(),
                durationSeconds,
                completedExercises: Number(row.exercises_completed) || 0,
                totalExercises: Number(metadata.totalExercises) || (exerciseResults?.length ?? 0),
                exerciseResults,
              },
            ];
          });
          const pendingWorkoutLocalIds = new Set(
            readSyncQueue(targetUserId)
              .filter((op) => op.kind === 'rpc' && op.action === 'save_workout_session')
              .map((op) => {
                const meta = op.payload?.metadata as Record<string, unknown> | undefined;
                return typeof meta?.localId === 'string' ? meta.localId : '';
              })
              .filter(Boolean),
          );
          const nextHistory = reconcileWorkoutHistoryFromCloud(
            restoredHistory,
            loadScopedHistory(targetUserId),
            pendingWorkoutLocalIds,
          ).slice(0, 100);
          saveScopedHistory(targetUserId, nextHistory);
          setHistory(nextHistory);
        }

        if (planQuery.error || historyResult.error) {
          const errObj = planQuery.error ?? historyResult.error;
          const tbl = planQuery.error ? 'workout_plans' : 'workout_sessions';
          if (isMissingSchemaError(errObj, tbl)) {
            reportDomainSync('workout', {
              status: 'error',
              missingMigration: true,
              lastError: `Missing table ${tbl}`,
              detail: 'Database migration required for training sync',
            });
          } else if (isNetworkSyncError(errObj)) {
            reportDomainSync('workout', {
              status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
              lastError: 'Unable to reach training sync',
              detail: 'Network error loading workout split',
            });
          } else {
            reportDomainSync('workout', {
              status: 'error',
              lastError: errObj?.message || 'Workout sync pull failed',
              detail: errObj?.message || 'Workout sync pull failed',
            });
          }
        } else {
          reportDomainSync('workout', {
            status: readSyncQueue(targetUserId).some((op) => op.kind === 'workout_plan') ? 'pending' : 'saved',
            missingMigration: false,
            lastError: null,
            lastSyncedAt: Date.now(),
          });
        }
      } catch (err) {
        console.warn('[training] cloud sync pull error:', err);
        reportDomainSync('workout', {
          status: isNetworkSyncError(err) && typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          lastError: err instanceof Error ? err.message : 'Training sync pull failed',
        });
      } finally {
        cloudSyncReadyRef.current = true;
      }
    },
    [],
  );

  // Switch scope when userId changes & pull cloud split/history on mount
  useEffect(() => {
    let cancelled = false;
    cloudSyncReadyRef.current = false;
    dirtyLocalPlanRef.current = false;
    idbHydratedScopeRef.current = null;
    const localDays = loadScopedDays(scopeKey);
    const localHist = loadScopedHistory(scopeKey);
    const sessionSnap = loadActiveSession(scopeKey);
    const shouldResume = Boolean(sessionSnap.running && sessionSnap.startedAt !== null);
    const validRestUntil =
      typeof sessionSnap.restUntil === 'number' && sessionSnap.restUntil > Date.now()
        ? sessionSnap.restUntil
        : null;
    const nextRestRemaining = validRestUntil
      ? Math.max(0, Math.ceil((validRestUntil - Date.now()) / 1000))
      : 0;

    setDays(localDays);
    setHistory(localHist);
    setActive(sessionSnap.active);
    setElapsed(
      shouldResume && sessionSnap.startedAt !== null
        ? computeElapsedSeconds(sessionSnap.startedAt, sessionSnap.elapsed, true)
        : sessionSnap.elapsed,
    );
    setStartedAt(sessionSnap.startedAt);
    setRunning(shouldResume);
    setRestUntil(nextRestRemaining > 0 ? validRestUntil : null);
    setRestRemaining(nextRestRemaining);
    setRestRunning(nextRestRemaining > 0);

    const hydrateFromIdb = async () => {
      const snap = await loadOfflineSnapshot<{ days?: Day[]; history?: WorkoutHistoryEntry[] }>(scopeKey, 'workout');
      if (cancelled) return;
      idbHydratedScopeRef.current = scopeKey;
      if (snap?.data) {
        if (!hasStoredWorkoutDays(scopeKey) && Array.isArray(snap.data.days) && snap.data.days.length === 6) {
          const sanitized = sanitizeDaysList(snap.data.days);
          setDays(sanitized);
          saveScopedDays(scopeKey, sanitized, Date.now());
        }
        if (!hasStoredWorkoutHistory(scopeKey) && Array.isArray(snap.data.history) && snap.data.history.length > 0) {
          setHistory(snap.data.history);
          saveScopedHistory(scopeKey, snap.data.history);
        }
      }
      if (!userId || !isSupabaseConfigured()) {
        cloudSyncReadyRef.current = true;
        reportDomainSync('workout', {
          status: 'local',
          missingMigration: false,
          lastError: null,
          detail: 'Local workout workspace',
        });
        return;
      }
      void pullPlanAndHistoryFromCloud(userId);
    };

    void hydrateFromIdb();
    return () => {
      cancelled = true;
    };
  }, [scopeKey, userId, pullPlanAndHistoryFromCloud]);

  // Mirror workout plan & history into IndexedDB for durable offline startup
  useEffect(() => {
    if (idbHydratedScopeRef.current !== scopeKey) return;
    void saveOfflineSnapshot(scopeKey, 'workout', { days, history }, null);
  }, [days, history, scopeKey]);

  // Listen for cross-device Realtime and focus/manual sync ticks
  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;
    const onTick = () => {
      void pullPlanAndHistoryFromCloud(userId);
    };
    const onRealtime = (e: Event) => {
      const detail = (e as CustomEvent<{ table?: string }>).detail;
      if (detail?.table === 'workout_plans' || detail?.table === 'workout_sessions') {
        void pullPlanAndHistoryFromCloud(userId);
      }
    };
    window.addEventListener('stryven-cloud-sync-tick', onTick);
    window.addEventListener('stryven-realtime-domain', onRealtime);
    return () => {
      window.removeEventListener('stryven-cloud-sync-tick', onTick);
      window.removeEventListener('stryven-realtime-domain', onRealtime);
    };
  }, [userId, pullPlanAndHistoryFromCloud]);

  const schedulePlanSync = useCallback(
    (nextDays: Day[]) => {
      const now = Date.now();
      saveScopedDays(scopeKey, nextDays, now);
      if (!userId || !isSupabaseConfigured()) return;
      dirtyLocalPlanRef.current = true;
      const updatedIso = new Date(now).toISOString();
      enqueueSyncOp(userId, {
        kind: 'workout_plan',
        payload: { days: serializeCloudDays(nextDays), updatedAt: updatedIso },
        updatedAt: now,
      });
      reportDomainSync('workout', {
        status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'pending',
        detail: 'Pending workout split sync…',
      });
      if (savePlanTimeoutRef.current !== null) window.clearTimeout(savePlanTimeoutRef.current);
      pendingPlanFlushRef.current = { days: nextDays, userId, updatedIso };
      savePlanTimeoutRef.current = window.setTimeout(() => {
        savePlanTimeoutRef.current = null;
        pendingPlanFlushRef.current = null;
        void pushPlanToCloud(nextDays, userId, updatedIso);
      }, 550);
    },
    [pushPlanToCloud, scopeKey, userId],
  );

  useEffect(() => {
    const flushPendingPlan = () => {
      if (savePlanTimeoutRef.current !== null) {
        window.clearTimeout(savePlanTimeoutRef.current);
        savePlanTimeoutRef.current = null;
      }
      const pending = pendingPlanFlushRef.current;
      if (pending) {
        pendingPlanFlushRef.current = null;
        void pushPlanToCloud(pending.days, pending.userId, pending.updatedIso);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingPlan();
    };
    window.addEventListener('beforeunload', flushPendingPlan);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushPendingPlan);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPendingPlan();
    };
  }, [pushPlanToCloud]);

  const dayBoundary = getWorkoutDayBoundary(active, days.length);
  const safeActive = dayBoundary.active;
  activeRef.current = safeActive;
  const current = days[safeActive] ?? days[0];

  const progress = useMemo(() => {
    const total = current.exercises.length;
    return total ? Math.round((current.exercises.filter((e) => e.done).length / total) * 100) : 0;
  }, [current]);

  const todayHistory = useMemo(() => history.filter((h) => dayKey(h.completedAt) === todayKey()), [history]);

  const selectDay = (targetIndex: number, moveFocus = false) => {
    const nextIndex = clampWorkoutDayIndex(targetIndex, days.length);
    activeRef.current = nextIndex;
    setActive(nextIndex);
    setEditingDay(false);
    setDayName('');
    if (moveFocus) {
      dayTabRefs.current[nextIndex]?.focus();
    }
  };

  const goToPreviousDay = (moveFocus = false) => {
    selectDay(getAdjacentWorkoutDayIndex(activeRef.current, -1, days.length), moveFocus);
  };

  const goToNextDay = (moveFocus = false) => {
    selectDay(getAdjacentWorkoutDayIndex(activeRef.current, 1, days.length), moveFocus);
  };

  const persistLocalOnly = (next: Day[]) => {
    setDays(next);
    try {
      localStorage.setItem(scopedKey(PLAN_KEY_PREFIX, scopeKey), JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const persistPlanChange = (next: Day[]) => {
    setDays(next);
    schedulePlanSync(next);
  };

  const updateCurrentPlan = (fn: (d: Day) => Day) =>
    persistPlanChange(days.map((d, i) => (i === safeActive ? fn(d) : d)));

  const updateCurrentCheckState = (fn: (d: Day) => Day) =>
    persistLocalOnly(days.map((d, i) => (i === safeActive ? fn(d) : d)));


  const toggle = (id: string) => {
    const nextDays = days.map((d, i) =>
      i === safeActive ? { ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, done: !e.done } : e)) } : d,
    );
    persistLocalOnly(nextDays);
    const nextCurrent = nextDays[safeActive] ?? nextDays[0];
    if (nextCurrent.exercises.length > 0 && nextCurrent.exercises.every((e) => e.done)) {
      playSound('workoutComplete');
    }
  };

  const logSet = (id: string) =>
    updateCurrentCheckState((d) => ({
      ...d,
      exercises: d.exercises.map((e) => {
        if (e.id !== id) return e;
        const completedSets = Math.min(Math.max(1, e.sets), (e.completedSets ?? 0) + 1);
        return { ...e, completedSets, done: completedSets >= e.sets };
      }),
    }));

  const updateActualReps = (id: string, value: string) =>
    updateCurrentCheckState((d) => ({
      ...d,
      exercises: d.exercises.map((e) =>
        e.id === id ? { ...e, actualReps: value.replace(/[^0-9]/g, '').slice(0, 4) } : e,
      ),
    }));

  const startRest = () => {
    setRestRemaining(restDuration);
    setRestUntil(Date.now() + restDuration * 1000);
    setRestRunning(true);
    playSound('click');
  };

  const stopRest = () => {
    setRestRunning(false);
    setRestUntil(null);
    setRestRemaining(0);
  };

  const saveDayName = () => {
    const value = dayName.trim();
    if (!value) return;
    updateCurrentPlan((d) => ({ ...d, name: value }));
    setEditingDay(false);
  };

  const saveExercise = () => {
    if (!exerciseDraft) return;
    const name = exerciseDraft.name.trim();
    const reps = exerciseDraft.reps.trim();
    if (!name || !reps) return;
    const sets = clampSetsCount(exerciseDraft.sets, 1);
    const safeImage = exerciseDraft.image ? sanitizeMediaUrl(exerciseDraft.image, 'image') ?? undefined : undefined;
    updateCurrentPlan((d) => ({
      ...d,
      exercises: exerciseDraft.id
        ? d.exercises.map((e) =>
            e.id === exerciseDraft.id ? { ...e, name, sets, reps, section: exerciseDraft.section, image: safeImage } : e,
          )
        : [
            ...d.exercises,
            {
              id: `${Date.now()}-${Math.random()}`,
              name,
              sets,
              reps,
              section: exerciseDraft.section,
              done: false,
              image: safeImage,
            },
          ],
    }));
    setExerciseDraft(null);
  };

  const remove = (id: string) =>
    updateCurrentPlan((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== id) }));

  const compressExerciseImage = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unable to read image'));
        img.onload = () => {
          const maxSize = 640;
          const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const webp = canvas.toDataURL('image/webp', 0.7);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.65));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

  const handleExerciseImage = async (file?: File) => {
    if (!file || !exerciseDraft) return;
    if (!ALLOWED_EXERCISE_IMAGE_TYPES.includes(file.type)) {
      toast({
        title: 'Invalid image type',
        message: 'Please choose a JPG, PNG, WebP, or GIF image.',
        type: 'error',
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'Image too large', message: 'Please choose an image under 10 MB.', type: 'error' });
      return;
    }
    try {
      const image = await compressExerciseImage(file);
      const safeImage = sanitizeMediaUrl(image, 'image');
      if (!safeImage) throw new Error('Invalid image encoding');
      setExerciseDraft({ ...exerciseDraft, image: safeImage });
    } catch (error) {
      console.error('[exercise image] failed to process image:', error);
      toast({
        title: 'Image processing failed',
        message: 'Could not load this image. Please choose a JPG, PNG, or WebP image.',
        type: 'error',
      });
    }
  };

  useEffect(() => {
    const checkNewDay = () => {
      const currentDate = todayKey();
      const dateStorageKey = scopedKey(DATE_KEY_PREFIX, scopeKey);
      const savedDate = localStorage.getItem(dateStorageKey);
      if (savedDate === currentDate) return;
      const stored = loadScopedDays(scopeKey);
      const next = stored.map((d) => ({
        ...d,
        exercises: d.exercises.map((e) => ({ ...e, done: false, completedSets: 0 })),
      }));
      setDays(next);
      try {
        localStorage.setItem(scopedKey(PLAN_KEY_PREFIX, scopeKey), JSON.stringify(next));
        localStorage.setItem(dateStorageKey, currentDate);
      } catch {
        /* ignore */
      }
    };
    checkNewDay();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkNewDay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [scopeKey]);

  useEffect(() => {
    const onHistory = () => setHistory(loadScopedHistory(scopeKey));
    window.addEventListener('stryven-workout-history-updated', onHistory);
    return () => window.removeEventListener('stryven-workout-history-updated', onHistory);
  }, [scopeKey]);

  useEffect(() => {
    try {
      const key = scopedKey(ACTIVE_SESSION_KEY_PREFIX, scopeKey);
      const serialized = serializeWorkoutSessionState(
        { active: safeActive, elapsed, startedAt, running, restUntil: restRunning ? restUntil : null },
        days.length,
      );
      if (serialized === null) localStorage.removeItem(key);
      else localStorage.setItem(key, serialized);
    } catch {
      /* Storage may be unavailable */
    }
  }, [safeActive, elapsed, startedAt, running, restRunning, restUntil, days.length, scopeKey]);

  useEffect(() => {
    if (!running || startedAt === null) return;
    const tick = () => setElapsed((prev) => computeElapsedSeconds(startedAt, prev, true));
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
  }, [running, startedAt]);

  useEffect(() => {
    if (!restRunning || restUntil === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((restUntil - Date.now()) / 1000));
      setRestRemaining(remaining);
      if (remaining === 0) {
        setRestRunning(false);
        setRestUntil(null);
        playSound('task');
      }
    };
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
  }, [restRunning, restUntil]);

  const startTimer = () => {
    if (running) return;
    const now = Date.now();
    setStartedAt(now - elapsed * 1000);
    setRunning(true);
    playSound('click');
  };

  const pauseTimer = () => {
    setElapsed((prev) => computeElapsedSeconds(startedAt, prev, running));
    setRunning(false);
    playSound('click');
  };

  const resetTimer = () => {
    setRunning(false);
    setElapsed(0);
    setStartedAt(null);
  };

  const finishTimer = () => {
    if (startedAt === null || finishingRef.current) return;
    finishingRef.current = true;
    try {
      const liveElapsed = computeElapsedSeconds(startedAt, elapsed, running);
      const durationSeconds = Math.max(1, Math.min(MAX_WORKOUT_SESSION_SECONDS, liveElapsed));
      const completedAt = Date.now();
      const entry: WorkoutHistoryEntry = {
        id: `${completedAt}-${Math.random()}`,
        dayId: current.id,
        dayName: current.name,
        startedAt,
        completedAt,
        durationSeconds,
        completedExercises: current.exercises.filter((exercise) => exercise.done).length,
        totalExercises: current.exercises.length,
        exerciseResults: current.exercises.map((exercise) => ({
          id: exercise.id,
          name: exercise.name,
          sets: exercise.sets,
          reps: exercise.reps,
          completedSets: exercise.completedSets ?? 0,
          actualReps: exercise.actualReps ?? '',
          done: exercise.done,
        })),
      };
      const nextHistory = [entry, ...loadScopedHistory(scopeKey)].slice(0, 100);
      saveScopedHistory(scopeKey, nextHistory);
      setHistory(nextHistory);
      const completedDayName = current.name;
      const savePromise = saveWorkoutSession('custom', durationSeconds, {
        localId: entry.id,
        dayId: entry.dayId,
        dayName: entry.dayName,
        startedAt: entry.startedAt,
        completedAt: entry.completedAt,
        totalExercises: entry.totalExercises,
        exerciseResults: entry.exerciseResults,
      });
      playSound('workoutComplete');
      void savePromise.then((outcome) => {
        const feedback = getWorkoutSessionDispatchFeedback(outcome, {
          dayName: completedDayName,
          durationLabel: formatDuration(durationSeconds),
        });
        if (!feedback) return;
        toast({
          title: feedback.title,
          message: feedback.message,
          type: feedback.type,
        });
      });
      window.dispatchEvent(new Event('stryven-workout-history-updated'));
      resetTimer();
      stopRest();
      setFocusMode(false);
    } finally {
      finishingRef.current = false;
    }
  };

  return {
    days,
    safeActive,
    current,
    progress,
    dayBoundary,
    dayTabRefs,
    todayHistory,
    history,
    expandedHistoryId,
    setExpandedHistoryId,
    editingDay,
    setEditingDay,
    dayName,
    setDayName,
    exerciseDraft,
    setExerciseDraft,
    focusMode,
    setFocusMode,
    running,
    elapsed,
    startedAt,
    restDuration,
    setRestDuration,
    restRemaining,
    restRunning,
    selectDay,
    goToPreviousDay,
    goToNextDay,
    toggle,
    logSet,
    updateActualReps,
    startRest,
    stopRest,
    saveDayName,
    saveExercise,
    remove,
    handleExerciseImage,
    startTimer,
    pauseTimer,
    resetTimer,
    finishTimer,
  };
}
