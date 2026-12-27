import type { AppState } from '../store/types';
import { getLocalDateKey } from './streak';

export const DAILY_XP_CAP_DEFAULT = 10000;
export const MAX_CUSTOM_TASKS = 15;
export const MAX_CUSTOM_TASK_XP = 100;
export const MAX_WORKOUT_SESSION_SECONDS = 14400;

export const CORE_TASK_POINT_MAP: Readonly<Record<string, number>> = {
  sleep: 60,
  train: 100,
  pray: 50,
  work: 90,
  eat_healthy: 50,
  read_quran: 50,
  water: 40,
};

export function isCanonicalCoreTask(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(CORE_TASK_POINT_MAP, id);
}

export function cleanSupabaseUrl(url?: string): string {
  if (!url) return '';
  let cleaned = url.trim();
  cleaned = cleaned.replace(/\/+$/, '');
  cleaned = cleaned.replace(/\/rest\/v1\/?$/i, '');
  return cleaned;
}

export function capTaskXp(value: number): number {
  return Math.min(200, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
}

export function capCustomTaskXp(value: number): number {
  return Math.min(MAX_CUSTOM_TASK_XP, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
}

export function resolveCanonicalMainTaskPoints(id: string, requestedPoints: number): number {
  return isCanonicalCoreTask(id) ? CORE_TASK_POINT_MAP[id] : capCustomTaskXp(requestedPoints);
}

export function calculateDailyXpAward(
  currentDailyXp: number,
  requestedXp: number,
  doubleXpActive: boolean,
  dailyCap = DAILY_XP_CAP_DEFAULT,
): { awardedXp: number; newDailyXp: number; capped: boolean } {
  const safeDaily = Math.max(0, Math.min(dailyCap, Math.floor(Number.isFinite(currentDailyXp) ? currentDailyXp : 0)));
  const safeRequested = Math.max(0, Math.floor(Number.isFinite(requestedXp) ? requestedXp : 0));
  const multiplier = doubleXpActive ? 2 : 1;
  const remaining = Math.max(0, dailyCap - safeDaily);
  const effectiveRequest = Math.floor(safeRequested * multiplier);
  const awardedXp = Math.min(effectiveRequest, remaining);
  const newDailyXp = Math.min(dailyCap, safeDaily + awardedXp);
  return {
    awardedXp,
    newDailyXp,
    capped: effectiveRequest > remaining || newDailyXp >= dailyCap,
  };
}

export function calculateDisciplineScoreFromTasks(
  coreTasks: ReadonlyArray<{ id: string; enabled: boolean }>,
  coreCompleted: Readonly<Record<string, boolean>>,
  customTasks: ReadonlyArray<{ id: string }>,
  customCompleted: Readonly<Record<string, boolean>>,
): number {
  const enabledMain = coreTasks.filter((t) => t.enabled);
  const mainDone = enabledMain.filter((t) => Boolean(coreCompleted[t.id])).length;
  const extraDone = customTasks.filter((t) => Boolean(customCompleted[t.id])).length;
  const totalPossible = enabledMain.length + customTasks.length;
  if (totalPossible <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((mainDone + extraDone) / totalPossible) * 100)));
}

export function sanitizeDayIndex(active: unknown, totalDays = 6): number {
  if (typeof active !== 'number' || !Number.isInteger(active)) return 0;
  if (active < 0 || active >= totalDays) return 0;
  return active;
}

export function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeElapsedSeconds(
  startedAt: number | null,
  fallbackElapsed: number,
  running: boolean,
  nowMs = Date.now(),
): number {
  const safeFallback = Math.max(0, Math.floor(Number.isFinite(fallbackElapsed) ? fallbackElapsed : 0));
  if (!running || startedAt === null || !Number.isFinite(startedAt)) {
    return safeFallback;
  }
  const computed = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
  return Math.max(safeFallback, computed);
}

export function countTodayCompletedQuests(
  coreCompleted: Readonly<Record<string, boolean>>,
  customCompleted: Readonly<Record<string, boolean>>,
): number {
  return (
    Object.values(coreCompleted ?? {}).filter(Boolean).length +
    Object.values(customCompleted ?? {}).filter(Boolean).length
  );
}

export function countTotalCompletedQuests(state: Pick<AppState, 'history' | 'coreCompleted' | 'customCompleted' | 'lastDailyResetDate'>): number {
  const todayKey = state.lastDailyResetDate || getLocalDateKey();
  let priorDaysTotal = 0;
  let todayHistoryTotal = 0;

  for (const day of state.history ?? []) {
    const count =
      Object.values(day.coreCompleted ?? {}).filter(Boolean).length +
      Object.values(day.customCompleted ?? {}).filter(Boolean).length;
    if (day.date === todayKey) {
      todayHistoryTotal = Math.max(todayHistoryTotal, count);
    } else {
      priorDaysTotal += count;
    }
  }

  const liveTodayTotal = countTodayCompletedQuests(state.coreCompleted, state.customCompleted);
  return priorDaysTotal + Math.max(todayHistoryTotal, liveTodayTotal);
}

export function countFullClearDays(state: Pick<AppState, 'history'>): number {
  return (state.history ?? []).filter((day) => Boolean(day.allMainDone)).length;
}

export function calculateAverageDiscipline(state: Pick<AppState, 'history'>): number | null {
  const list = state.history ?? [];
  if (!list.length) return null;
  return Math.round(list.reduce((sum, day) => sum + Math.max(0, day.disciplineScore ?? 0), 0) / list.length);
}

export interface RequirementSpec {
  minXp?: number;
  minStreak?: number;
  minBestStreak?: number;
  minWorkouts?: number;
  minTrainingMinutes?: number;
  minQuestsCompleted?: number;
  minFullClearDays?: number;
}

export interface ProgressionSnapshot {
  xp: number;
  streak: number;
  bestStreak: number;
  workouts: number;
  trainingMinutes: number;
  questsCompleted: number;
  fullClearDays: number;
}

export function snapshotFromState(state: AppState): ProgressionSnapshot {
  return {
    xp: Math.max(0, state.xp ?? 0),
    streak: Math.max(0, state.streak ?? 0),
    bestStreak: Math.max(0, state.bestStreak ?? 0),
    workouts: (state.workoutSessions ?? []).length,
    trainingMinutes: Math.floor((state.totalWorkoutSeconds ?? 0) / 60),
    questsCompleted: countTotalCompletedQuests(state),
    fullClearDays: countFullClearDays(state),
  };
}

export interface RequirementEvaluation {
  unlocked: boolean;
  pct: number;
  checks: { label: string; current: number; target: number; met: boolean }[];
}

export function evaluateRequirement(req: RequirementSpec, snap: ProgressionSnapshot): RequirementEvaluation {
  const checks: { label: string; current: number; target: number; met: boolean }[] = [];

  if (req.minXp !== undefined) {
    checks.push({ label: 'Total XP', current: snap.xp, target: req.minXp, met: snap.xp >= req.minXp });
  }
  if (req.minWorkouts !== undefined) {
    checks.push({ label: 'Training Sessions', current: snap.workouts, target: req.minWorkouts, met: snap.workouts >= req.minWorkouts });
  }
  if (req.minTrainingMinutes !== undefined) {
    checks.push({ label: 'Training Minutes', current: snap.trainingMinutes, target: req.minTrainingMinutes, met: snap.trainingMinutes >= req.minTrainingMinutes });
  }
  if (req.minQuestsCompleted !== undefined) {
    checks.push({ label: 'Quests Completed', current: snap.questsCompleted, target: req.minQuestsCompleted, met: snap.questsCompleted >= req.minQuestsCompleted });
  }
  if (req.minStreak !== undefined) {
    checks.push({ label: 'Current Streak', current: snap.streak, target: req.minStreak, met: snap.streak >= req.minStreak });
  }
  if (req.minBestStreak !== undefined) {
    checks.push({ label: 'Best Streak', current: snap.bestStreak, target: req.minBestStreak, met: snap.bestStreak >= req.minBestStreak });
  }
  if (req.minFullClearDays !== undefined) {
    checks.push({ label: 'Full-Clear Days', current: snap.fullClearDays, target: req.minFullClearDays, met: snap.fullClearDays >= req.minFullClearDays });
  }

  if (checks.length === 0) {
    return { unlocked: true, pct: 100, checks: [] };
  }

  const totalRatio = checks.reduce((acc, c) => acc + Math.min(1, c.current / Math.max(1, c.target)), 0);
  const pct = Math.round((totalRatio / checks.length) * 100);
  return {
    unlocked: checks.every((c) => c.met),
    pct,
    checks,
  };
}

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;
const SAFE_VIDEO_DATA_URL_RE = /^data:video\/(?:mp4|webm|ogg);base64,[a-z0-9+/=]+$/i;
const UNSAFE_CSS_CHARS_RE = /["'()\\<>\r\n]/;

export function sanitizeCssHexColor(raw: unknown, fallback = '#3975E8'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export const CUSTOM_BG_COLOR_STORAGE_PREFIX = 'stryven-custom-bg-color';
export const CUSTOM_BG_COLOR_OWNER_KEY = 'stryven-custom-bg-color-owner-v1';

export function customBgColorStorageKey(userId: string | null | undefined): string {
  return `${CUSTOM_BG_COLOR_STORAGE_PREFIX}:${userId || 'offline-hunter'}`;
}

export function readScopedCustomBgColor(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  userId: string | null | undefined,
): string {
  const scopeKey = userId || 'offline-hunter';
  try {
    const scoped = storage.getItem(customBgColorStorageKey(scopeKey));
    if (scoped !== null) return sanitizeCssHexColor(scoped, '');
    const legacyOwner = storage.getItem(CUSTOM_BG_COLOR_OWNER_KEY);
    const legacy = storage.getItem(CUSTOM_BG_COLOR_STORAGE_PREFIX);
    if (legacy && (!legacyOwner || legacyOwner === scopeKey)) {
      const safe = sanitizeCssHexColor(legacy, '');
      if (safe) {
        storage.setItem(CUSTOM_BG_COLOR_OWNER_KEY, scopeKey);
        storage.setItem(customBgColorStorageKey(scopeKey), safe);
        return safe;
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return '';
}

export function sanitizeMediaUrl(raw: unknown, kind: 'image' | 'video' | 'any' = 'any'): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || UNSAFE_CSS_CHARS_RE.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if ((kind === 'image' || kind === 'any') && SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }
  if ((kind === 'video' || kind === 'any') && SAFE_VIDEO_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Accept only the tightly-scoped object keys generated by STRYVEN's private
 * Supabase backgrounds bucket, in addition to normal safe media URLs.
 * This keeps cloud/local preference normalization from discarding private
 * object paths while refusing arbitrary relative URLs.
 */
export function sanitizeMediaOrStoragePath(
  raw: unknown,
  kind: 'image' | 'video',
): string | null {
  const safeMediaUrl = sanitizeMediaUrl(raw, kind);
  if (safeMediaUrl) return safeMediaUrl;
  if (typeof raw !== 'string') return null;

  const value = raw.trim();
  if (!value || value.length > 512 || value.startsWith('/') || value.includes('\\') || value.includes('?') || value.includes('#')) {
    return null;
  }

  const parts = value.split('/');
  if (parts.length !== 2) return null;

  const [ownerId, fileName] = parts;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId);
  if (!isUuid) return null;

  const filePattern = kind === 'image'
    ? /^image-\d+\.(?:jpg|jpeg|png|webp|gif)$/i
    : /^video-\d+\.(?:mp4|webm|ogg)$/i;

  return filePattern.test(fileName) ? value : null;
}

export function formatStreakDays(count: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  return `${safe} ${safe === 1 ? 'day' : 'days'}`;
}

export function clampSetsCount(value: unknown, fallback = 3): number {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string' && value.trim() === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(50, Math.floor(num)));
}

export function isMissingRpcError(error: unknown, fnName?: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof err.code === 'string' ? err.code.toLowerCase() : '';
  const text = `${code} ${typeof err.message === 'string' ? err.message : ''} ${typeof err.details === 'string' ? err.details : ''}`.toLowerCase();
  if (code === 'pgrst202' || code === '42883') return true;
  if (text.includes('pgrst202') || text.includes('42883')) return true;
  if (text.includes('could not find the function') && text.includes('schema cache')) {
    return fnName ? text.includes(fnName.toLowerCase()) : true;
  }
  return false;
}

export function isMissingSchemaError(error: unknown, relationName?: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof err.code === 'string' ? err.code.toLowerCase() : '';
  const text = `${code} ${typeof err.message === 'string' ? err.message : ''} ${typeof err.details === 'string' ? err.details : ''}`.toLowerCase();
  if (code === 'pgrst205' || code === '42p01') return true;
  if (text.includes('pgrst205') || text.includes('42p01')) return true;
  if (text.includes('does not exist') || text.includes('schema cache')) {
    return relationName ? text.includes(relationName.toLowerCase()) : true;
  }
  return false;
}

