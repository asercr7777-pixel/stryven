import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronUp, Pencil, Plus, RotateCcw, Trash2, X, Play, Pause, Square, Clock, History, Dumbbell } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ALL_CHAPTERS } from '../data/story';
import { playSound } from '../lib/sound';
import { clampSetsCount, computeElapsedSeconds, formatTimerClock, MAX_WORKOUT_SESSION_SECONDS, sanitizeDayIndex, sanitizeMediaUrl } from '../lib/progression';
import { toast } from './ui/Toast';
import { PageHeader } from './ui/PageHeader';
import { EmptyState } from './ui/EmptyState';

type Section = 'stretching' | 'main' | 'plyometric';
type Exercise = { id: string; name: string; sets: number; reps: string; section: Section; done: boolean; image?: string; completedSets?: number; actualReps?: string };
type Day = { id: string; name: string; exercises: Exercise[] };
export type WorkoutHistoryEntry = {
  id: string;
  dayId: string;
  dayName: string;
  startedAt: number;
  completedAt: number;
  durationSeconds: number;
  completedExercises?: number;
  totalExercises?: number;
  exerciseResults?: { id: string; name: string; sets: number; reps: string; completedSets: number; actualReps: string; done: boolean }[];
};

const KEY = 'stryven-six-day-workout-v1';
const PLAN_OWNER_KEY = 'stryven-six-day-workout-owner-v1';
const DATE_KEY = 'stryven-six-day-workout-date-v1';
const ACTIVE_SESSION_KEY = 'stryven-active-workout-session-v1';
const STORY_WORKOUT_KEY = 'stryven-story-workout-events-v1';
export const WORKOUT_HISTORY_KEY = 'stryven-workout-history-v1';
const ALLOWED_EXERCISE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const seedNames = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6'];

function initial(): Day[] {
  return seedNames.map((name, i) => ({ id: `day-${i + 1}`, name, exercises: [] }));
}

function load(): Day[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const value = JSON.parse(raw);
      if (Array.isArray(value) && value.length === 6) {
        const placeholders = new Set(['Dynamic Stretching', 'Main Strength Exercise', 'Plyometric Drill']);
        return value.map((day) => ({
          ...day,
          exercises: Array.isArray(day.exercises) ? day.exercises.filter((exercise: Exercise) => !placeholders.has(exercise.name)) : [],
        }));
      }
    }
  } catch {
    return initial();
  }
  return initial();
}

function loadHistory(): WorkoutHistoryEntry[] {
  try {
    const raw = localStorage.getItem(WORKOUT_HISTORY_KEY);
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function loadActiveSession(): { active: number; elapsed: number; startedAt: number | null } {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return { active: 0, elapsed: 0, startedAt: null };
    const value = JSON.parse(raw);
    return {
      active: sanitizeDayIndex(value.active, 6),
      elapsed: Number.isFinite(value.elapsed) ? Math.max(0, Math.floor(value.elapsed)) : 0,
      startedAt: Number.isFinite(value.startedAt) ? value.startedAt : null,
    };
  } catch {
    return { active: 0, elapsed: 0, startedAt: null };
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

function loadStoryWorkoutEvents(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORY_WORKOUT_KEY);
    const value = raw ? JSON.parse(raw) : {};
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

const labels: Record<Section, string> = { stretching: 'Stretching', main: 'Main Training', plyometric: 'Plyometric' };

export function SixDayWorkout() {
  const { state, saveWorkoutSession, completeStoryMission } = useStore();
  const { user } = useAuth();
  const userId = user?.id;
  const cloudRestoreStartedFor = useRef<string | null>(null);
  const cloudHistoryLoadedFor = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const [cloudPlanReady, setCloudPlanReady] = useState(false);
  const [days, setDays] = useState<Day[]>(load);
  const [savedSession] = useState(loadActiveSession);
  const [active, setActive] = useState(savedSession.active);
  const [editingDay, setEditingDay] = useState(false);
  const [dayName, setDayName] = useState('');
  const [exerciseDraft, setExerciseDraft] = useState<{ id?: string; name: string; sets: string; reps: string; section: Section; image?: string } | null>(null);
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>(loadHistory);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(savedSession.elapsed);
  const [startedAt, setStartedAt] = useState<number | null>(savedSession.startedAt);
  const [restDuration, setRestDuration] = useState(60);
  const [restRemaining, setRestRemaining] = useState(0);
  const [restRunning, setRestRunning] = useState(false);
  const [restUntil, setRestUntil] = useState<number | null>(null);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) {
      setCloudPlanReady(true);
      return;
    }
    if (cloudRestoreStartedFor.current === userId) return;
    setCloudPlanReady(false);
    cloudRestoreStartedFor.current = userId;
    const localPlan = localStorage.getItem(KEY);
    const localPlanOwner = localStorage.getItem(PLAN_OWNER_KEY);
    if (localPlanOwner === userId) {
      setCloudPlanReady(true);
      return;
    }
    if (!localPlanOwner && localPlan !== null) {
      localStorage.setItem(PLAN_OWNER_KEY, userId);
      setCloudPlanReady(true);
      return;
    }
    if (localPlanOwner && localPlanOwner !== userId) {
      localStorage.removeItem(KEY);
      localStorage.removeItem(WORKOUT_HISTORY_KEY);
      localStorage.removeItem(ACTIVE_SESSION_KEY);
      localStorage.removeItem(STORY_WORKOUT_KEY);
      localStorage.removeItem(DATE_KEY);
      setDays(initial());
      setHistory([]);
      setRunning(false);
      setElapsed(0);
      setStartedAt(null);
    }
    let cancelled = false;
    async function restoreCloudPlan() {
      try {
        if (localStorage.getItem(KEY) !== null) return;
        const [planResult, libraryResult] = await Promise.all([
          supabase.from('workout_plans').select('days').eq('user_id', userId).maybeSingle(),
          supabase.from('syrox_user_exercises').select('id,name,category').eq('user_id', userId),
        ]);
        if (planResult.error) throw planResult.error;
        if (libraryResult.error) throw libraryResult.error;
        let saved: unknown = planResult.data?.days;
        if (typeof saved === 'string') {
          try {
            saved = JSON.parse(saved);
          } catch {
            saved = [];
          }
        }
        if (!Array.isArray(saved)) return;
        const library = new Map((libraryResult.data ?? []).map((row) => [row.id, row]));
        const restored: Day[] = seedNames.map((fallback, index) => {
          const raw =
            (saved as Record<string, unknown>[]).find((item) => Number(item.dayNumber) === index + 1) ??
            (saved as Record<string, unknown>[])[index];
          if (!raw) return { id: `day-${index + 1}`, name: fallback, exercises: [] };
          const entries = Array.isArray(raw.exercises) ? (raw.exercises as Record<string, unknown>[]) : [];
          const exercises: Exercise[] = entries.flatMap((entry, exerciseIndex) => {
            const exerciseId = typeof entry.exerciseId === 'string' ? entry.exerciseId : '';
            const libraryExercise = exerciseId ? library.get(exerciseId) : undefined;
            const name = (typeof entry.name === 'string' ? entry.name : libraryExercise?.name ?? '').trim();
            if (!name) return [];
            const sectionValue = String(entry.section ?? libraryExercise?.category ?? 'main').toLowerCase();
            const section: Section = sectionValue === 'stretching' ? 'stretching' : sectionValue === 'plyometric' ? 'plyometric' : 'main';
            const sets = Number(entry.sets);
            return [
              {
                id: typeof entry.id === 'string' ? entry.id : `cloud-${exerciseId || index + '-' + exerciseIndex}`,
                name,
                sets: Number.isFinite(sets) ? Math.max(1, Math.min(50, Math.floor(sets))) : 3,
                reps: String(entry.repTarget ?? entry.reps ?? '8-12'),
                section,
                done: false,
                completedSets: 0,
                actualReps: '',
              },
            ];
          });
          return {
            id: `day-${index + 1}`,
            name: String(raw.name || fallback).slice(0, 80),
            exercises,
          };
        });
        if (!restored.some((day) => day.exercises.length > 0)) return;
        localStorage.setItem(KEY, JSON.stringify(restored));
        if (!cancelled) setDays(restored);
      } catch (error) {
        console.warn('[training] cloud six-day recovery skipped; saved data remains unchanged', error);
      } finally {
        if (!cancelled && userId) {
          localStorage.setItem(PLAN_OWNER_KEY, userId);
          setCloudPlanReady(true);
        } else if (!cancelled) {
          setCloudPlanReady(true);
        }
      }
    }
    void restoreCloudPlan();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !cloudPlanReady || !isSupabaseConfigured()) return;
    const timeout = window.setTimeout(() => {
      const cloudDays = days.map((day, index) => ({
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
      void supabase
        .from('workout_plans')
        .upsert({ user_id: userId, days: cloudDays, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
        .then(({ error }) => {
          if (error) console.error('[training] six-day plan cloud sync failed:', error);
        });
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [days, userId, cloudPlanReady]);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured() || cloudHistoryLoadedFor.current === userId) return;
    cloudHistoryLoadedFor.current = userId;
    let cancelled = false;
    async function restoreHistory() {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id,started_at,ended_at,completed_at,duration_seconds,exercises_completed,metadata')
        .eq('user_id', userId)
        .eq('workout_type', 'custom')
        .order('completed_at', { ascending: false })
        .limit(100);
      if (error) {
        console.warn('[training] cloud workout history restore failed:', error);
        return;
      }
      if (cancelled || !Array.isArray(data)) return;
      const restored: WorkoutHistoryEntry[] = data.flatMap((row) => {
        const metadata = row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {};
        if (typeof metadata.dayName !== 'string' || typeof metadata.dayId !== 'string') return [];
        const startedAtValue = typeof row.started_at === 'string' ? new Date(row.started_at).getTime() : Number(metadata.startedAt);
        const completedAtValue = typeof row.ended_at === 'string' ? new Date(row.ended_at).getTime() : new Date(row.completed_at).getTime();
        const durationSeconds = Number(row.duration_seconds) || 0;
        const exerciseResults = Array.isArray(metadata.exerciseResults) ? (metadata.exerciseResults as WorkoutHistoryEntry['exerciseResults']) : [];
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
      if (!restored.length) return;
      const merged = new Map<string, WorkoutHistoryEntry>();
      [...loadHistory(), ...restored].forEach((entry) => merged.set(entry.id, entry));
      const next = [...merged.values()].sort((a, b) => b.completedAt - a.completedAt).slice(0, 100);
      localStorage.setItem(WORKOUT_HISTORY_KEY, JSON.stringify(next));
      setHistory(next);
    }
    void restoreHistory();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const current = days[active];
  const progress = useMemo(() => {
    const total = current.exercises.length;
    return total ? Math.round((current.exercises.filter((e) => e.done).length / total) * 100) : 0;
  }, [current]);
  const todayHistory = useMemo(() => history.filter((h) => dayKey(h.completedAt) === todayKey()), [history]);
  const persist = (next: Day[]) => {
    setDays(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  const syncStoryAfterWorkout = (durationSeconds: number) => {
    const today = todayKey();
    const events = loadStoryWorkoutEvents();
    const eventKey = `${today}:${current.id}`;
    if (!events[eventKey]) events[eventKey] = Date.now();
    localStorage.setItem(STORY_WORKOUT_KEY, JSON.stringify(events));
    const chapter = ALL_CHAPTERS.find((item) => item.number === Math.min(state.storyChapter + 1, 30));
    if (!chapter) return;
    const workoutCountToday = state.workoutSessions.filter((session) => dayKey(session.completedAt) === today).length + 1;
    chapter.missions
      .filter((mission) => mission.type === 'workout' && !state.storyCompletedMissions[mission.id] && workoutCountToday >= mission.target)
      .forEach((mission) => completeStoryMission(mission.id, { xp: mission.xpReward, coins: 0 }));
    window.dispatchEvent(
      new CustomEvent('stryven-story-event', { detail: { type: 'workout_completed', dayId: current.id, dayName: current.name, durationSeconds, date: today, workoutCountToday } }),
    );
  };

  const updateCurrent = (fn: (d: Day) => Day) => persist(days.map((d, i) => (i === active ? fn(d) : d)));
  const toggle = (id: string) => {
    const nextDays = days.map((d, i) =>
      i === active ? { ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, done: !e.done } : e)) } : d,
    );
    persist(nextDays);
    const nextCurrent = nextDays[active];
    if (nextCurrent.exercises.length > 0 && nextCurrent.exercises.every((e) => e.done)) playSound('workoutComplete');
  };
  const logSet = (id: string) =>
    updateCurrent((d) => ({
      ...d,
      exercises: d.exercises.map((e) => {
        if (e.id !== id) return e;
        const completedSets = Math.min(Math.max(1, e.sets), (e.completedSets ?? 0) + 1);
        return { ...e, completedSets, done: completedSets >= e.sets };
      }),
    }));
  const updateActualReps = (id: string, value: string) =>
    updateCurrent((d) => ({
      ...d,
      exercises: d.exercises.map((e) => (e.id === id ? { ...e, actualReps: value.replace(/[^0-9]/g, '').slice(0, 4) } : e)),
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
    updateCurrent((d) => ({ ...d, name: value }));
    setEditingDay(false);
  };

  const saveExercise = () => {
    if (!exerciseDraft) return;
    const name = exerciseDraft.name.trim();
    const reps = exerciseDraft.reps.trim();
    if (!name || !reps) return;
    const sets = clampSetsCount(exerciseDraft.sets, 1);
    const safeImage = exerciseDraft.image ? sanitizeMediaUrl(exerciseDraft.image, 'image') ?? undefined : undefined;
    updateCurrent((d) => ({
      ...d,
      exercises: exerciseDraft.id
        ? d.exercises.map((e) =>
            e.id === exerciseDraft.id ? { ...e, name, sets, reps, section: exerciseDraft.section, image: safeImage } : e,
          )
        : [
            ...d.exercises,
            { id: `${Date.now()}-${Math.random()}`, name, sets, reps, section: exerciseDraft.section, done: false, image: safeImage },
          ],
    }));
    setExerciseDraft(null);
  };

  const remove = (id: string) => updateCurrent((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== id) }));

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
      toast({ title: 'Invalid image type', message: 'Please choose a JPG, PNG, WebP, or GIF image.', type: 'error' });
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
      toast({ title: 'Image processing failed', message: 'Could not load this image. Please choose a JPG, PNG, or WebP image.', type: 'error' });
    }
  };

  useEffect(() => {
    const checkNewDay = () => {
      const currentDate = todayKey();
      const savedDate = localStorage.getItem(DATE_KEY);
      if (savedDate === currentDate) return;
      const stored = load();
      const next = stored.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e, done: false })) }));
      setDays(next);
      localStorage.setItem(KEY, JSON.stringify(next));
      localStorage.setItem(DATE_KEY, currentDate);
    };
    checkNewDay();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkNewDay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const onHistory = () => setHistory(loadHistory());
    window.addEventListener('stryven-workout-history-updated', onHistory);
    return () => window.removeEventListener('stryven-workout-history-updated', onHistory);
  }, []);

  useEffect(() => {
    try {
      if (startedAt === null && elapsed === 0) localStorage.removeItem(ACTIVE_SESSION_KEY);
      else localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ active, elapsed, startedAt }));
    } catch {
      /* Storage may be unavailable */
    }
  }, [active, elapsed, startedAt]);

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

  useEffect(() => {
    if (!exerciseDraft) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExerciseDraft(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exerciseDraft]);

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
      const nextHistory = [entry, ...loadHistory()].slice(0, 100);
      localStorage.setItem(WORKOUT_HISTORY_KEY, JSON.stringify(nextHistory));
      setHistory(nextHistory);
      saveWorkoutSession('custom', durationSeconds, {
        localId: entry.id,
        dayId: entry.dayId,
        dayName: entry.dayName,
        startedAt: entry.startedAt,
        completedAt: entry.completedAt,
        totalExercises: entry.totalExercises,
        exerciseResults: entry.exerciseResults,
      });
      syncStoryAfterWorkout(durationSeconds);
      playSound('workoutComplete');
      toast({ title: 'Training session saved', message: `${current.name} (${formatDuration(durationSeconds)}) recorded.`, type: 'success' });
      window.dispatchEvent(new Event('stryven-workout-history-updated'));
      resetTimer();
      stopRest();
    } finally {
      finishingRef.current = false;
    }
  };

  const formatDate = (timestamp: number) =>
    new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }).format(timestamp);
  const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;

  const exerciseModal =
    exerciseDraft && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-start sm:items-center justify-center overflow-y-auto overscroll-contain bg-black/75 backdrop-blur-sm p-3 sm:p-5"
            role="presentation"
            onClick={() => setExerciseDraft(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={exerciseDraft.id ? 'Edit exercise' : 'Add exercise'}
              className="sv-surface !w-[min(92vw,540px)] !max-w-[540px] !max-h-[calc(100dvh-1.5rem)] !overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 my-0 sm:my-auto shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center gap-3">
                <h2 className="font-display text-lg sm:text-xl font-bold text-ink-100 truncate">
                  {exerciseDraft.id ? 'Edit Exercise' : 'Add Exercise'}
                </h2>
                <button
                  type="button"
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-300 hover:bg-white/10"
                  onClick={() => setExerciseDraft(null)}
                >
                  <X size={19} />
                </button>
              </div>
              <input
                autoFocus
                className="input"
                placeholder="Exercise name"
                value={exerciseDraft.name}
                onChange={(e) => setExerciseDraft({ ...exerciseDraft, name: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  className="input tabular-nums"
                  type="number"
                  min="1"
                  max="50"
                  aria-label="Sets"
                  value={exerciseDraft.sets}
                  onChange={(e) => setExerciseDraft({ ...exerciseDraft, sets: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
                />
                <input
                  className="input"
                  placeholder="Reps / time"
                  aria-label="Reps or time"
                  value={exerciseDraft.reps}
                  onChange={(e) => setExerciseDraft({ ...exerciseDraft, reps: e.target.value })}
                />
              </div>
              <select
                className="input"
                aria-label="Training section"
                value={exerciseDraft.section}
                onChange={(e) => setExerciseDraft({ ...exerciseDraft, section: e.target.value as Section })}
              >
                <option value="stretching">Stretching</option>
                <option value="main">Main Training</option>
                <option value="plyometric">Plyometric</option>
              </select>
              <div className="space-y-2">
                <label className="eyebrow-label text-ink-300 block">Exercise reference image</label>
                <input
                  className="input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => {
                    void handleExerciseImage(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
                {sanitizeMediaUrl(exerciseDraft.image, 'image') && (
                  <div className="relative overflow-hidden rounded-xl border border-white/10 bg-ink-950/60">
                    <img src={sanitizeMediaUrl(exerciseDraft.image, 'image')!} alt="Exercise preview" className="w-full max-h-48 object-contain" />
                    <button
                      type="button"
                      className="btn-ghost absolute right-2 top-2 !min-h-[38px] p-2"
                      onClick={() => setExerciseDraft({ ...exerciseDraft, image: undefined })}
                      aria-label="Remove exercise image"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn-primary sticky bottom-0 z-10 w-full"
                onClick={saveExercise}
                disabled={!exerciseDraft.name.trim() || !exerciseDraft.reps.trim()}
              >
                Save Exercise
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Training System"
        title="Training Command"
        description="Build your own 6-day training split, log sets and reps in real time, and track every session."
        right={
          <div className="sv-surface px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono tabular-nums">
            <Dumbbell size={16} className="text-frost-400" />
            <span className="font-bold text-ink-100">
              {todayHistory.length} session{todayHistory.length === 1 ? '' : 's'} today
            </span>
          </div>
        }
      />

      {/* 6-Day Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {days.map((d, i) => {
          const isSelected = active === i;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                if (!running && startedAt === null) setActive(i);
              }}
              disabled={running || startedAt !== null}
              className={`sv-surface p-3.5 text-left transition min-h-[76px] ${
                isSelected ? '!border-ember-400 bg-ember-500/15' : 'hover:border-white/25'
              } ${running || startedAt !== null ? 'cursor-default opacity-80' : ''}`}
            >
              <span className="eyebrow-label block">Day {i + 1}</span>
              <p className="font-display font-bold text-sm text-ink-100 truncate mt-1">{d.name}</p>
              <p className="text-xs font-mono tabular-nums text-ink-400 mt-1">
                {d.exercises.filter((e) => e.done).length}/{d.exercises.length} done
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected Day Header & Progress */}
      <section className="sv-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {editingDay ? (
              <div className="flex flex-wrap gap-2">
                <input
                  autoFocus
                  value={dayName}
                  onChange={(e) => setDayName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveDayName()}
                  className="input max-w-xs"
                  placeholder="Day name"
                />
                <button type="button" onClick={saveDayName} className="btn-primary">
                  Save
                </button>
                <button type="button" onClick={() => setEditingDay(false)} className="btn-ghost" aria-label="Cancel renaming day">
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-2xl font-bold text-ink-100">{current.name}</h2>
                  <button
                    type="button"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-400 hover:bg-white/5 hover:text-ink-100 transition"
                    aria-label="Edit day name"
                    onClick={() => {
                      setDayName(current.name);
                      setEditingDay(true);
                    }}
                    disabled={running}
                  >
                    <Pencil size={15} />
                  </button>
                </div>
                <p className="text-xs font-mono tabular-nums text-ink-400">
                  Day {active + 1} · {progress}% exercises confirmed
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setExerciseDraft({ name: '', sets: '3', reps: '8-12', section: 'main' })}
            className="btn-primary"
            disabled={running}
          >
            <Plus size={17} />
            <span>Add Exercise</span>
          </button>
        </div>

        <div className="h-2 bg-ink-950 rounded-full overflow-hidden border border-white/5">
          <div className="h-full bg-ember-500 transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
      </section>

      {/* Workout & Rest Timers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 sv-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock size={18} className="text-ember-400" />
              <h2 className="font-display text-lg font-bold text-ink-100">Workout Timer</h2>
            </div>
            <span className="text-xs font-mono text-ink-400">Target: {current.name}</span>
          </div>
          <div className="text-center py-2">
            <div className="font-mono text-4xl sm:text-5xl font-bold tracking-wider tabular-nums text-ink-100">
              {formatTimerClock(elapsed)}
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {!running ? (
              <button type="button" className="btn-primary" onClick={startTimer}>
                <Play size={16} />
                <span>{elapsed > 0 ? 'Resume' : 'Start Session'}</span>
              </button>
            ) : (
              <button type="button" className="btn-ghost" onClick={pauseTimer}>
                <Pause size={16} />
                <span>Pause</span>
              </button>
            )}
            <button type="button" className="btn-ghost" onClick={resetTimer} disabled={elapsed === 0 && startedAt === null}>
              <RotateCcw size={16} />
              <span>Reset</span>
            </button>
            <button
              type="button"
              className={startedAt === null ? 'btn-ghost' : 'btn-primary'}
              onClick={finishTimer}
              disabled={startedAt === null}
            >
              <Square size={15} />
              <span>Finish &amp; Save</span>
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 sv-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock size={18} className="text-frost-400" />
              <h2 className="font-display text-lg font-bold text-ink-100">Rest Timer</h2>
            </div>
            <strong className="font-mono text-2xl tabular-nums text-frost-400">{formatTimerClock(restRemaining)}</strong>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[30, 60, 90, 120].map((seconds) => (
              <button
                key={seconds}
                type="button"
                className={`btn-ghost !px-2 text-xs font-mono tabular-nums ${
                  restDuration === seconds ? '!border-frost-400 !bg-frost-500/15 text-frost-400' : ''
                }`}
                onClick={() => setRestDuration(seconds)}
                disabled={restRunning}
              >
                {seconds}s
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary w-full" onClick={restRunning ? stopRest : startRest}>
            {restRunning ? 'Stop Rest' : `Start ${restDuration}s Rest`}
          </button>
        </section>
      </div>

      {/* Exercise Sections */}
      {(['stretching', 'main', 'plyometric'] as Section[]).map((section) => {
        const items = current.exercises.filter((e) => e.section === section);
        return (
          <section key={section} className="sv-surface p-4 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold uppercase tracking-wider text-ember-400">{labels[section]}</h3>
              <span className="font-mono text-xs tabular-nums text-ink-400">
                {items.filter((e) => e.done).length}/{items.length}
              </span>
            </div>

            {items.length === 0 ? (
              <p className="text-sm text-ink-400 py-2">No exercises in {labels[section].toLowerCase()} yet.</p>
            ) : (
              <div className="space-y-2.5">
                {items.map((ex) => (
                  <div
                    key={ex.id}
                    className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 transition ${
                      ex.done ? 'border-emerald-500/35 bg-emerald-500/10' : 'border-white/10 bg-ink-950/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggle(ex.id)}
                      className={`h-11 w-11 shrink-0 rounded-xl border flex items-center justify-center transition ${
                        ex.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-white/20 text-ink-300 hover:border-ember-400'
                      }`}
                      aria-label={ex.done ? `Mark ${ex.name} incomplete` : `Mark ${ex.name} complete`}
                    >
                      {ex.done && <Check size={17} />}
                    </button>

                    <div className="flex-1 min-w-[150px] flex items-center gap-3">
                      {sanitizeMediaUrl(ex.image, 'image') && <img src={sanitizeMediaUrl(ex.image, 'image')!} alt="" className="w-12 h-12 rounded-lg object-cover border border-white/10 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className={`font-semibold text-sm truncate ${ex.done ? 'line-through text-ink-400' : 'text-ink-100'}`}>{ex.name}</p>
                        <p className="text-xs font-mono tabular-nums text-ink-400">
                          {ex.sets} sets × {ex.reps} · {ex.completedSets ?? 0}/{ex.sets} sets logged
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      <input
                        type="number"
                        min="0"
                        max="9999"
                        inputMode="numeric"
                        aria-label={`Actual reps for ${ex.name}`}
                        className="input !w-[88px] !px-2.5 text-xs tabular-nums"
                        placeholder="Reps"
                        value={ex.actualReps ?? ''}
                        onChange={(e) => updateActualReps(ex.id, e.target.value)}
                        disabled={startedAt === null}
                      />
                      <button
                        type="button"
                        className="btn-ghost !px-3 text-xs"
                        onClick={() => {
                          logSet(ex.id);
                          if ((ex.completedSets ?? 0) + 1 >= ex.sets) startRest();
                        }}
                        disabled={startedAt === null || (ex.completedSets ?? 0) >= ex.sets}
                        title="Log one completed set"
                      >
                        + Set
                      </button>
                      <button
                        type="button"
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-400 hover:bg-white/5 hover:text-ink-100 transition"
                        aria-label={`Edit ${ex.name}`}
                        onClick={() => setExerciseDraft({ id: ex.id, name: ex.name, sets: String(ex.sets), reps: ex.reps, section: ex.section, image: ex.image })}
                        disabled={running}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-400 hover:bg-danger-500/15 hover:text-danger-400 transition"
                        aria-label={`Delete ${ex.name}`}
                        onClick={() => remove(ex.id)}
                        disabled={running}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}

      {/* Workout History */}
      <section className="sv-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <History size={18} className="text-ember-400" />
          <div>
            <h2 className="font-display text-lg font-bold text-ink-100">Workout History</h2>
            <p className="text-xs text-ink-400">Duration, time, and completed sets are preserved for every saved session.</p>
          </div>
        </div>

        {history.length === 0 ? (
          <EmptyState
            icon={<History size={20} />}
            title="No completed sessions yet"
            description="Start the workout timer above and finish a session to record your first log."
          />
        ) : (
          <div className="space-y-2.5">
            {history.slice(0, 8).map((entry) => {
              const hasDetails = Array.isArray(entry.exerciseResults) && entry.exerciseResults.length > 0;
              const expanded = expandedHistoryId === entry.id;
              return (
                <div key={entry.id} className="glass-soft p-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ember-500/10 text-ember-400">
                      <Clock size={16} />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                      <p className="font-semibold text-sm text-ink-100">{entry.dayName}</p>
                      <p className="text-xs text-ink-400">{formatDate(entry.completedAt)}</p>
                      {typeof entry.completedExercises === 'number' && (
                        <p className="text-xs font-mono tabular-nums text-ink-400 mt-0.5">
                          {entry.completedExercises}/{entry.totalExercises ?? entry.completedExercises} exercises ·{' '}
                          {entry.exerciseResults?.reduce((sum, exercise) => sum + exercise.completedSets, 0) ?? 0} sets logged
                        </p>
                      )}
                    </div>
                    <div className="text-sm font-mono font-bold tabular-nums text-ink-100">{formatDuration(entry.durationSeconds)}</div>
                    {hasDetails && (
                      <button
                        type="button"
                        className="btn-ghost !min-h-[40px] px-3 text-xs"
                        aria-expanded={expanded}
                        aria-label={expanded ? `Hide details for ${entry.dayName}` : `Show details for ${entry.dayName}`}
                        onClick={() => setExpandedHistoryId(expanded ? null : entry.id)}
                      >
                        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        <span>Details</span>
                      </button>
                    )}
                  </div>
                  {expanded && hasDetails && (
                    <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5">
                      {entry.exerciseResults!.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-300 px-2.5 py-1.5 rounded-lg bg-ink-950/60"
                        >
                          <span className="font-medium text-ink-100">
                            {ex.done ? '✓ ' : ''}
                            {ex.name}
                          </span>
                          <span className="font-mono tabular-nums text-ink-400">
                            {ex.completedSets}/{ex.sets} sets · target {ex.reps}
                            {ex.actualReps ? ` · actual ${ex.actualReps}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {exerciseModal}
    </div>
  );
}

export default SixDayWorkout;
