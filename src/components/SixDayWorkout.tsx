import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Dumbbell, Pencil, Plus, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useAuth } from '../lib/auth';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ALL_CHAPTERS } from '../data/story';
import { playSound } from '../lib/sound';
import {
  clampSetsCount,
  computeElapsedSeconds,
  MAX_WORKOUT_SESSION_SECONDS,
  sanitizeMediaUrl,
} from '../lib/progression';
import {
  clampWorkoutDayIndex,
  getAdjacentWorkoutDayIndex,
  getWorkoutDayBoundary,
  parseWorkoutSessionState,
  serializeWorkoutSessionState,
} from '../lib/trainingNavigation';
import { toast } from './ui/Toast';
import { PageHeader } from './ui/PageHeader';
import { ProgressBar } from './ui/ProgressBar';
import { SessionTimerDeck } from './training/SessionTimerDeck';
import { RestTimerBar } from './training/RestTimerBar';
import { ExerciseRow } from './training/ExerciseRow';
import { ExerciseModal } from './training/ExerciseModal';
import { WorkoutHistory } from './training/WorkoutHistory';
import {
  SECTION_LABELS,
  type Day,
  type Exercise,
  type ExerciseDraft,
  type Section,
  type WorkoutHistoryEntry,
} from './training/types';

export type { WorkoutHistoryEntry };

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
          exercises: Array.isArray(day.exercises)
            ? day.exercises.filter((exercise: Exercise) => !placeholders.has(exercise.name))
            : [],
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
    return parseWorkoutSessionState(localStorage.getItem(ACTIVE_SESSION_KEY), 6);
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

function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export function SixDayWorkout() {
  const { state, saveWorkoutSession, completeStoryMission } = useStore();
  const { user } = useAuth();
  const userId = user?.id;
  const cloudRestoreStartedFor = useRef<string | null>(null);
  const cloudHistoryLoadedFor = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const dayTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeRef = useRef(0);
  const [cloudPlanReady, setCloudPlanReady] = useState(false);
  const [days, setDays] = useState<Day[]>(load);
  const [savedSession] = useState(loadActiveSession);
  const [active, setActive] = useState(savedSession.active);
  const [editingDay, setEditingDay] = useState(false);
  const [dayName, setDayName] = useState('');
  const [exerciseDraft, setExerciseDraft] = useState<ExerciseDraft | null>(null);
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>(loadHistory);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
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
      setActive(0);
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
            const section: Section =
              sectionValue === 'stretching' ? 'stretching' : sectionValue === 'plyometric' ? 'plyometric' : 'main';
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
    const workoutCountToday =
      state.workoutSessions.filter((session) => dayKey(session.completedAt) === today).length + 1;
    chapter.missions
      .filter(
        (mission) =>
          mission.type === 'workout' && !state.storyCompletedMissions[mission.id] && workoutCountToday >= mission.target,
      )
      .forEach((mission) => completeStoryMission(mission.id, { xp: mission.xpReward, coins: 0 }));
    window.dispatchEvent(
      new CustomEvent('stryven-story-event', {
        detail: {
          type: 'workout_completed',
          dayId: current.id,
          dayName: current.name,
          durationSeconds,
          date: today,
          workoutCountToday,
        },
      }),
    );
  };

  const updateCurrent = (fn: (d: Day) => Day) => persist(days.map((d, i) => (i === safeActive ? fn(d) : d)));

  const toggle = (id: string) => {
    const nextDays = days.map((d, i) =>
      i === safeActive ? { ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, done: !e.done } : e)) } : d,
    );
    persist(nextDays);
    const nextCurrent = nextDays[safeActive] ?? nextDays[0];
    if (nextCurrent.exercises.length > 0 && nextCurrent.exercises.every((e) => e.done)) {
      playSound('workoutComplete');
    }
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
    updateCurrent((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== id) }));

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
      const serialized = serializeWorkoutSessionState({ active: safeActive, elapsed, startedAt }, days.length);
      if (serialized === null) localStorage.removeItem(ACTIVE_SESSION_KEY);
      else localStorage.setItem(ACTIVE_SESSION_KEY, serialized);
    } catch {
      /* Storage may be unavailable */
    }
  }, [safeActive, elapsed, startedAt, days.length]);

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
      toast({
        title: 'Training session saved',
        message: `${current.name} (${formatDuration(durationSeconds)}) recorded.`,
        type: 'success',
      });
      window.dispatchEvent(new Event('stryven-workout-history-updated'));
      resetTimer();
      stopRest();
      setFocusMode(false);
    } finally {
      finishingRef.current = false;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Training Chamber"
        title="Training"
        description="Build your custom 6-day training split, log sets and reps live, and track every completed session."
        right={
          <div className="border border-white/[0.12] rounded-md bg-ink-950/75 px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono tabular-nums">
            <Dumbbell size={16} className="text-accent-sec-400" />
            <span className="font-bold text-ink-100">
              {todayHistory.length} session{todayHistory.length === 1 ? '' : 's'} today
            </span>
          </div>
        }
      />

      {/* Unified Command Deck: 6-Day Ribbon + Active Day Header + Live Clocks */}
      <div className="sv-monolith overflow-hidden">
        {!focusMode && (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-white/[0.08] border-b border-white/[0.08]"
            role="tablist"
            aria-label="Training split days"
          >
            {days.map((d, i) => {
              const isSelected = safeActive === i;
              return (
                <button
                  key={d.id}
                  ref={(el) => {
                    dayTabRefs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => selectDay(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      goToNextDay(true);
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      goToPreviousDay(true);
                    } else if (e.key === 'Home') {
                      e.preventDefault();
                      selectDay(0, true);
                    } else if (e.key === 'End') {
                      e.preventDefault();
                      selectDay(days.length - 1, true);
                    }
                  }}
                  className={`relative p-3.5 text-left transition-colors min-h-[76px] focus-visible:outline-offset-[-2px] ${
                    isSelected ? 'bg-accent-500/[0.12]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute inset-x-0 top-0 h-[2px] bg-accent-400" aria-hidden="true" />
                  )}
                  <span className={`eyebrow-label block ${isSelected ? 'text-accent-400' : ''}`}>Day {i + 1}</span>
                  <p className="font-display font-bold text-sm text-ink-100 truncate mt-1">{d.name}</p>
                  <p className="text-xs font-mono tabular-nums text-ink-400 mt-1">
                    {d.exercises.filter((e) => e.done).length}/{d.exercises.length} done
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Day Header & Boundary Stepper */}
        <div className="p-5 sm:p-6 space-y-4 border-b border-white/[0.08]">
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
                  <button
                    type="button"
                    onClick={() => setEditingDay(false)}
                    className="btn-ghost"
                    aria-label="Cancel renaming day"
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-ink-100">{current.name}</h2>
                    <button
                      type="button"
                      className="flex h-11 w-11 items-center justify-center rounded-md text-ink-400 hover:bg-white/[0.06] hover:text-ink-100 transition"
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
                    Day {safeActive + 1} of {days.length} · {progress}% exercises confirmed
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="border border-white/[0.12] rounded-md inline-flex items-stretch divide-x divide-white/[0.08] overflow-hidden bg-ink-950/60"
                role="group"
                aria-label="Workout day navigation"
              >
                <button
                  type="button"
                  onClick={() => goToPreviousDay(false)}
                  disabled={!dayBoundary.hasPrevious}
                  aria-label="Previous workout day"
                  className="flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-ink-200 transition hover:bg-white/[0.05] hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={15} />
                  <span>Previous</span>
                </button>
                <span
                  className="flex min-h-[44px] items-center px-3 font-mono text-xs font-semibold tabular-nums text-ink-300"
                  aria-live="polite"
                >
                  {safeActive + 1}/{days.length}
                </span>
                <button
                  type="button"
                  onClick={() => goToNextDay(false)}
                  disabled={!dayBoundary.hasNext}
                  aria-label="Next workout day"
                  className="flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-ink-200 transition hover:bg-white/[0.05] hover:text-ink-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight size={15} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setExerciseDraft({ name: '', sets: '3', reps: '8-12', section: 'main' })}
                className="btn-ghost"
                disabled={running}
              >
                <Plus size={17} />
                <span>Add Exercise</span>
              </button>
            </div>
          </div>

          <ProgressBar value={progress} compact tone="accent" />
        </div>

        {/* Integrated Hardware Timers (7/5 Split Divided by Single Hairline) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
          <div className="lg:col-span-7">
            <SessionTimerDeck
              dayName={current.name}
              elapsed={elapsed}
              running={running}
              startedAt={startedAt}
              focusMode={focusMode}
              onToggleFocusMode={() => setFocusMode((v) => !v)}
              onStart={startTimer}
              onPause={pauseTimer}
              onReset={resetTimer}
              onFinish={finishTimer}
            />
          </div>
          <div className="lg:col-span-5">
            <RestTimerBar
              restDuration={restDuration}
              restRemaining={restRemaining}
              restRunning={restRunning}
              onSelectDuration={setRestDuration}
              onStart={startRest}
              onStop={stopRest}
            />
          </div>
        </div>
      </div>

      {/* Unified 3-Phase Workout Ledger */}
      <div className="border border-white/[0.1] rounded-md bg-elevated1/65 divide-y divide-white/[0.1] overflow-hidden">
        {(['stretching', 'main', 'plyometric'] as Section[]).map((section) => {
          const items = current.exercises.filter((e) => e.section === section);
          return (
            <section key={section}>
              <div className="px-5 py-3.5 flex items-center justify-between bg-ink-950/50 border-b border-white/[0.07]">
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-accent-400">
                  {SECTION_LABELS[section]}
                </h3>
                <span className="font-mono text-xs tabular-nums text-ink-400">
                  {items.filter((e) => e.done).length}/{items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="text-xs text-ink-400 px-5 py-4">
                  No exercises in {SECTION_LABELS[section].toLowerCase()} yet.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.08]">
                  {items.map((ex) => (
                    <ExerciseRow
                      key={`${current.id}-${ex.id}`}
                      exercise={ex}
                      running={running}
                      sessionStarted={startedAt !== null}
                      onToggle={toggle}
                      onLogSet={(id, completedAllSets) => {
                        logSet(id);
                        if (completedAllSets) startRest();
                      }}
                      onUpdateActualReps={updateActualReps}
                      onEdit={(exercise) =>
                        setExerciseDraft({
                          id: exercise.id,
                          name: exercise.name,
                          sets: String(exercise.sets),
                          reps: exercise.reps,
                          section: exercise.section,
                          image: exercise.image,
                        })
                      }
                      onDelete={remove}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Workout History (Collapsed in Focus Mode) */}
      {!focusMode && (
        <WorkoutHistory
          history={history}
          expandedHistoryId={expandedHistoryId}
          onToggleExpand={(id) => setExpandedHistoryId(expandedHistoryId === id ? null : id)}
        />
      )}

      <ExerciseModal
        draft={exerciseDraft}
        onClose={() => setExerciseDraft(null)}
        onChange={setExerciseDraft}
        onSave={saveExercise}
        onUploadImage={(file) => void handleExerciseImage(file)}
      />
    </div>
  );
}

export default SixDayWorkout;
