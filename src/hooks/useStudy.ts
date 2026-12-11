import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { todayStr, uid } from '../store/defaults';
import { useStore } from '../store/useStore';
import {
  calculateStudySessionXp,
  clearActiveStudyTimer,
  computeStudyAnalytics,
  computeStudyElapsedSeconds,
  createIdleStudyTimerSnapshot,
  DAILY_STUDY_XP_CAP,
  DEFAULT_STUDY_GOALS,
  loadActiveStudyTimer,
  MAX_STUDY_SUBJECTS,
  normalizeStudySubjectInput,
  pauseStudyTimerSnapshot,
  readLocalStudySubjects,
  saveActiveStudyTimer,
  startStudyTimerSnapshot,
  writeLocalStudySubjects,
  type ActiveStudyTimerSnapshot,
  type StudyGoals,
  type StudySubject,
} from '../lib/study';

function isMissingStudySchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  const text = `${err.code ?? ''} ${err.message ?? ''}`.toLowerCase();
  return text.includes('42p01') || text.includes('pgrst205') || text.includes('study_subjects');
}

interface CloudSubjectRow {
  id: string;
  local_id?: string | null;
  title: string;
  color: string;
  weekly_target_minutes: number;
  archived?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StudySubjectDraft {
  title: string;
  color?: string;
  weeklyTargetMinutes?: number;
}

export function useStudy() {
  const { user } = useAuth();
  const { state, updateStudyGoals, completeStudySession } = useStore();
  const scopeKey = user?.id ?? 'offline-hunter';

  const [subjects, setSubjects] = useState<StudySubject[]>(() => readLocalStudySubjects(scopeKey));
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [activeTimer, setActiveTimer] = useState<ActiveStudyTimerSnapshot>(
    () => loadActiveStudyTimer() ?? createIdleStudyTimerSnapshot(null),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => {
    const existing = loadActiveStudyTimer();
    if (existing?.subjectId) return existing.subjectId;
    const local = readLocalStudySubjects(scopeKey);
    return local[0]?.id ?? '';
  });

  // Sync subjects when authenticated user changes (cloud with localStorage fallback)
  useEffect(() => {
    let active = true;
    const localFallback = readLocalStudySubjects(scopeKey);
    setSubjects(localFallback);
    setSelectedSubjectId((prev) =>
      localFallback.some((s) => s.id === prev) ? prev : (localFallback[0]?.id ?? ''),
    );

    if (!isSupabaseConfigured() || !user?.id) return;

    setSubjectsLoading(true);
    void supabase
      .from('study_subjects')
      .select('id, local_id, title, color, weekly_target_minutes, archived, created_at, updated_at')
      .eq('user_id', user.id)
      .eq('archived', false)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        setSubjectsLoading(false);
        if (error) {
          if (!isMissingStudySchemaError(error)) {
            console.warn('[useStudy] subjects fetch error:', error);
          }
          return;
        }
        const cloudRows = Array.isArray(data) ? (data as CloudSubjectRow[]) : [];
        const mapped: StudySubject[] = cloudRows.map((row) => ({
          id: row.id,
          title: row.title,
          color: row.color || '#38bdf8',
          weeklyTargetMinutes: Math.max(0, Number(row.weekly_target_minutes) || 0),
          createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
        }));
        const cloudLocalIds = new Set(cloudRows.map((row) => row.local_id).filter((id): id is string => Boolean(id)));
        const localOnly = localFallback.filter((subject) =>
          !cloudLocalIds.has(subject.id) &&
          !cloudRows.some((row) => row.id === subject.id || row.title.trim().toLowerCase() === subject.title.trim().toLowerCase()),
        );
        const merged = [
          ...mapped,
          ...localOnly,
        ];
        setSubjects(merged);
        writeLocalStudySubjects(scopeKey, merged);
        setSelectedSubjectId((prev) =>
          merged.some((s) => s.id === prev) ? prev : (merged[0]?.id ?? ''),
        );

        // Recover locally-created subjects into the cloud using the stable local_id
        // so a retry is idempotent and the subject appears on every device.
        if (localOnly.length > 0 && user?.id) {
          void Promise.all(localOnly.map(async (subject) => {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(subject.id);
            const payload: Record<string, unknown> = {
              user_id: user.id,
              local_id: subject.id,
              title: subject.title,
              color: subject.color,
              weekly_target_minutes: subject.weeklyTargetMinutes,
            };
            if (isUuid) payload.id = subject.id;
            const { data: saved, error: saveError } = await supabase
              .from('study_subjects')
              .upsert(payload, { onConflict: 'user_id,local_id' })
              .select('id, local_id, title, color, weekly_target_minutes, created_at, updated_at')
              .single();
            if (saveError || !saved || !active) return null;
            return {
              localId: subject.id,
              synced: {
                id: saved.id,
                title: saved.title,
                color: saved.color || '#38bdf8',
                weeklyTargetMinutes: Math.max(0, Number(saved.weekly_target_minutes) || 0),
                createdAt: saved.created_at ? new Date(saved.created_at).getTime() : Date.now(),
                updatedAt: saved.updated_at ? new Date(saved.updated_at).getTime() : Date.now(),
              } as StudySubject,
            };
          })).then((results) => {
            if (!active) return;
            const replacements = results.filter((item): item is { localId: string; synced: StudySubject } => item !== null);
            if (!replacements.length) return;
            setSubjects((current) => {
              const next = current.map((subject) => replacements.find((item) => item.localId === subject.id)?.synced ?? subject);
              writeLocalStudySubjects(scopeKey, next);
              return next;
            });
            setSelectedSubjectId((current) => replacements.find((item) => item.localId === current)?.synced.id ?? current);
          });
        }
      });

    return () => {
      active = false;
    };
  }, [scopeKey, user?.id]);

  // Live 1s ticker + tab visibility resync for running study timer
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

  const today = todayStr();
  const dailyStudyXpUsed = state.studyDailyXpDate === today ? (state.dailyStudyXp ?? 0) : 0;
  const remainingDailyStudyXp = Math.max(0, DAILY_STUDY_XP_CAP - dailyStudyXpUsed);
  const previewXpResult = useMemo(
    () =>
      calculateStudySessionXp({
        durationSeconds: elapsedSeconds,
        todayStudyXp: dailyStudyXpUsed,
        todayTotalXp: state.dailyXp,
        dailyTotalXpCap: state.dailyCap,
      }),
    [elapsedSeconds, dailyStudyXpUsed, state.dailyXp, state.dailyCap],
  );

  const goals: StudyGoals = useMemo(
    () => state.studyGoals ?? DEFAULT_STUDY_GOALS,
    [state.studyGoals],
  );

  const sessions = useMemo(() => state.studySessions ?? [], [state.studySessions]);

  const analytics = useMemo(
    () =>
      computeStudyAnalytics({
        subjects,
        sessions,
        goals,
        todayKey: today,
      }),
    [subjects, sessions, goals, today],
  );

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === (activeTimer.status !== 'idle' ? activeTimer.subjectId : selectedSubjectId)) ?? null,
    [subjects, activeTimer.status, activeTimer.subjectId, selectedSubjectId],
  );

  const addSubject = useCallback(
    async (input: StudySubjectDraft): Promise<{ ok: boolean; error?: string; subject?: StudySubject }> => {
      if (subjects.length >= MAX_STUDY_SUBJECTS) {
        return { ok: false, error: `Maximum ${MAX_STUDY_SUBJECTS} subjects allowed.` };
      }
      const normalized = normalizeStudySubjectInput(input);
      if (!normalized) {
        return { ok: false, error: 'Please enter a valid subject title.' };
      }
      if (subjects.some((s) => s.title.toLowerCase() === normalized.title.toLowerCase())) {
        return { ok: false, error: 'A subject with this name already exists.' };
      }

      const localId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `subj-${uid()}`;
      const now = Date.now();
      const newSubject: StudySubject = {
        id: localId,
        title: normalized.title,
        color: normalized.color,
        weeklyTargetMinutes: normalized.weeklyTargetMinutes,
        createdAt: now,
        updatedAt: now,
      };

      const updated = [...subjects, newSubject];
      setSubjects(updated);
      writeLocalStudySubjects(scopeKey, updated);
      setSelectedSubjectId(newSubject.id);

      if (isSupabaseConfigured() && user?.id) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(localId);
        const insertPayload: Record<string, unknown> = {
          user_id: user.id,
          local_id: localId,
          title: newSubject.title,
          color: newSubject.color,
          weekly_target_minutes: newSubject.weeklyTargetMinutes,
        };
        if (isUuid) insertPayload.id = localId;

        const { data, error } = await supabase
          .from('study_subjects')
          .insert(insertPayload)
          .select('id, title, color, weekly_target_minutes, created_at, updated_at')
          .single();

        if (!error && data) {
          const row = data as CloudSubjectRow;
          const synced: StudySubject = {
            id: row.id,
            title: row.title,
            color: row.color,
            weeklyTargetMinutes: row.weekly_target_minutes,
            createdAt: row.created_at ? new Date(row.created_at).getTime() : now,
            updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : now,
          };
          setSubjects((prev) => {
            const next = prev.map((item) => (item.id === localId ? synced : item));
            writeLocalStudySubjects(scopeKey, next);
            return next;
          });
          setSelectedSubjectId((prev) => (prev === localId ? synced.id : prev));
          return { ok: true, subject: synced };
        }
        if (error && !isMissingStudySchemaError(error)) {
          console.warn('[useStudy] create subject cloud error:', error);
        }
      }

      return { ok: true, subject: newSubject };
    },
    [scopeKey, subjects, user?.id],
  );

  const updateSubject = useCallback(
    async (
      subjectId: string,
      input: StudySubjectDraft,
    ): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeStudySubjectInput(input);
      if (!normalized) {
        return { ok: false, error: 'Please enter a valid subject title.' };
      }
      if (
        subjects.some(
          (s) => s.id !== subjectId && s.title.toLowerCase() === normalized.title.toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Another subject already uses this name.' };
      }

      const now = Date.now();
      const nextList = subjects.map((item) =>
        item.id === subjectId
          ? {
              ...item,
              title: normalized.title,
              color: normalized.color,
              weeklyTargetMinutes: normalized.weeklyTargetMinutes,
              updatedAt: now,
            }
          : item,
      );
      setSubjects(nextList);
      writeLocalStudySubjects(scopeKey, nextList);

      if (isSupabaseConfigured() && user?.id) {
        const { error } = await supabase
          .from('study_subjects')
          .update({
            title: normalized.title,
            color: normalized.color,
            weekly_target_minutes: normalized.weeklyTargetMinutes,
            updated_at: new Date(now).toISOString(),
          })
          .eq('id', subjectId)
          .eq('user_id', user.id);
        if (error && !isMissingStudySchemaError(error)) {
          console.warn('[useStudy] update subject cloud error:', error);
        }
      }

      return { ok: true };
    },
    [scopeKey, subjects, user?.id],
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      const remaining = subjects.filter((s) => s.id !== subjectId);
      setSubjects(remaining);
      writeLocalStudySubjects(scopeKey, remaining);
      if (selectedSubjectId === subjectId) {
        setSelectedSubjectId(remaining[0]?.id ?? '');
      }
      if (activeTimer.subjectId === subjectId) {
        const updatedTimer = { ...activeTimer, subjectId: remaining[0]?.id ?? null };
        setActiveTimer(updatedTimer);
        saveActiveStudyTimer(updatedTimer);
      }

      if (isSupabaseConfigured() && user?.id) {
        const { error } = await supabase
          .from('study_subjects')
          .delete()
          .eq('id', subjectId)
          .eq('user_id', user.id);
        if (error && !isMissingStudySchemaError(error)) {
          console.warn('[useStudy] delete subject cloud error:', error);
        }
      }
    },
    [activeTimer, scopeKey, selectedSubjectId, subjects, user?.id],
  );

  const startSession = useCallback(
    (subjectOverride?: StudySubject | null) => {
      if (activeTimer.status === 'running') return;
      const targetSubjectId =
        subjectOverride?.id ??
        (selectedSubjectId && subjects.some((s) => s.id === selectedSubjectId) ? selectedSubjectId : subjects[0]?.id ?? null);
      const now = Date.now();
      const sessionId = activeTimer.sessionId || `study-${uid()}`;
      const nextSnapshot = startStudyTimerSnapshot(activeTimer, targetSubjectId, sessionId, now);
      setActiveTimer(nextSnapshot);
      setNowMs(now);
      saveActiveStudyTimer(nextSnapshot);
    },
    [activeTimer, selectedSubjectId, subjects],
  );

  const pauseSession = useCallback(() => {
    if (activeTimer.status !== 'running') return;
    const now = Date.now();
    const paused = pauseStudyTimerSnapshot(activeTimer, now);
    setActiveTimer(paused);
    setNowMs(now);
    saveActiveStudyTimer(paused);
  }, [activeTimer]);

  const resumeSession = useCallback(() => {
    if (activeTimer.status !== 'paused') return;
    const now = Date.now();
    const resumed = startStudyTimerSnapshot(activeTimer, activeTimer.subjectId, activeTimer.sessionId || `study-${uid()}`, now);
    setActiveTimer(resumed);
    setNowMs(now);
    saveActiveStudyTimer(resumed);
  }, [activeTimer]);

  const updateActiveNotes = useCallback(
    (notes: string) => {
      const updated: ActiveStudyTimerSnapshot = { ...activeTimer, notes: notes.slice(0, 500) };
      setActiveTimer(updated);
      saveActiveStudyTimer(updated);
    },
    [activeTimer],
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
      if (activeTimer.status !== 'idle' || activeTimer.notes.trim()) {
        saveActiveStudyTimer(updated);
      }
    },
    [activeTimer],
  );

  const cancelSession = useCallback(() => {
    const idle = createIdleStudyTimerSnapshot(selectedSubjectId || null);
    setActiveTimer(idle);
    clearActiveStudyTimer();
  }, [selectedSubjectId]);

  const finishSession = useCallback(() => {
    if (activeTimer.status === 'idle') {
      return { recorded: false, xpAwarded: 0, durationSeconds: 0, tooShort: true };
    }
    const now = Date.now();
    const duration = computeStudyElapsedSeconds(activeTimer, now);
    if (duration < 60) {
      return { recorded: false, xpAwarded: 0, durationSeconds: duration, tooShort: true };
    }
    const matchedSubject = subjects.find((s) => s.id === activeTimer.subjectId) ?? null;
    const result = completeStudySession({
      subjectId: matchedSubject?.id ?? null,
      subjectTitle: matchedSubject?.title ?? 'Unassigned Focus',
      subjectColor: matchedSubject?.color,
      durationSeconds: duration,
      startedAt: activeTimer.initialStartedAt ?? now - duration * 1000,
      endedAt: now,
      notes: activeTimer.notes,
      localId: activeTimer.sessionId || `study-${uid()}`,
    });
    const idle = createIdleStudyTimerSnapshot(selectedSubjectId || null);
    setActiveTimer(idle);
    clearActiveStudyTimer();
    return {
      recorded: result.recorded,
      xpAwarded: result.xpAwarded,
      durationSeconds: duration,
      tooShort: false,
    };
  }, [activeTimer, completeStudySession, selectedSubjectId, subjects]);

  return {
    subjects,
    subjectsLoading,
    selectedSubject,
    selectedSubjectId,
    setSelectedSubjectId,
    addSubject,
    updateSubject,
    deleteSubject,
    goals,
    updateStudyGoals,
    sessions,
    analytics,
    activeTimer,
    elapsedSeconds,
    previewXp: previewXpResult.xpAwarded,
    previewQualifiesForXp: previewXpResult.qualifiesForXp,
    dailyStudyXpUsed,
    remainingDailyStudyXp,
    startSession,
    pauseSession,
    resumeSession,
    updateActiveNotes,
    updateActiveSubject,
    cancelSession,
    finishSession,
  };
}
