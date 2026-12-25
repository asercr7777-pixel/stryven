import { sanitizeDayIndex } from './progression';
import type { WorkoutHistoryEntry } from '../components/training/types';

export interface ActiveWorkoutSessionSnapshot {
  active: number;
  elapsed: number;
  startedAt: number | null;
  running?: boolean;
  restUntil?: number | null;
}

export interface WorkoutDayBoundary {
  active: number;
  isFirst: boolean;
  isLast: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
}

export function clampWorkoutDayIndex(index: number, totalDays = 6): number {
  if (!Number.isFinite(totalDays) || totalDays <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(Math.floor(totalDays) - 1, Math.floor(index)));
}

export function getAdjacentWorkoutDayIndex(
  current: number,
  direction: -1 | 1,
  totalDays = 6,
): number {
  const safeCurrent = sanitizeDayIndex(current, totalDays);
  return clampWorkoutDayIndex(safeCurrent + direction, totalDays);
}

export function getWorkoutDayBoundary(current: number, totalDays = 6): WorkoutDayBoundary {
  const safeTotal = Number.isFinite(totalDays) && totalDays > 0 ? Math.floor(totalDays) : 0;
  const active = safeTotal > 0 ? sanitizeDayIndex(current, safeTotal) : 0;
  const isFirst = active <= 0;
  const isLast = safeTotal === 0 || active >= safeTotal - 1;
  return {
    active,
    isFirst,
    isLast,
    hasPrevious: !isFirst && safeTotal > 1,
    hasNext: !isLast && safeTotal > 1,
  };
}

export function serializeWorkoutSessionState(
  session: ActiveWorkoutSessionSnapshot,
  totalDays = 6,
): string | null {
  const active = sanitizeDayIndex(session.active, totalDays);
  const elapsed = Number.isFinite(session.elapsed) ? Math.max(0, Math.floor(session.elapsed)) : 0;
  const startedAt =
    typeof session.startedAt === 'number' && Number.isFinite(session.startedAt)
      ? session.startedAt
      : null;
  const running = Boolean(session.running && startedAt !== null);
  const restUntil =
    typeof session.restUntil === 'number' && Number.isFinite(session.restUntil) && session.restUntil > 0
      ? session.restUntil
      : null;

  if (active === 0 && elapsed === 0 && startedAt === null && !running && restUntil === null) {
    return null;
  }

  return JSON.stringify({ active, elapsed, startedAt, running, restUntil });
}

export function parseWorkoutSessionState(
  raw: string | null,
  totalDays = 6,
): ActiveWorkoutSessionSnapshot {
  if (!raw) return { active: 0, elapsed: 0, startedAt: null, running: false, restUntil: null };
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const startedAt =
      typeof value?.startedAt === 'number' && Number.isFinite(value.startedAt)
        ? value.startedAt
        : null;
    return {
      active: sanitizeDayIndex(value?.active, totalDays),
      elapsed:
        typeof value?.elapsed === 'number' && Number.isFinite(value.elapsed)
          ? Math.max(0, Math.floor(value.elapsed))
          : 0,
      startedAt,
      running: Boolean(value?.running && startedAt !== null),
      restUntil:
        typeof value?.restUntil === 'number' && Number.isFinite(value.restUntil) && value.restUntil > 0
          ? value.restUntil
          : null,
    };
  } catch {
    return { active: 0, elapsed: 0, startedAt: null, running: false, restUntil: null };
  }
}

export function reconcileWorkoutHistoryFromCloud(
  cloudEntries: ReadonlyArray<WorkoutHistoryEntry>,
  localEntries: ReadonlyArray<WorkoutHistoryEntry>,
  pendingLocalIds: ReadonlySet<string>,
): WorkoutHistoryEntry[] {
  const seen = new Set<string>();
  const merged: WorkoutHistoryEntry[] = [];

  for (const entry of cloudEntries) {
    if (!entry?.id || seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push(entry);
  }

  for (const local of localEntries) {
    if (!local?.id || seen.has(local.id)) continue;
    if (!pendingLocalIds.has(local.id)) continue;
    seen.add(local.id);
    merged.push(local);
  }

  merged.sort((a, b) => b.completedAt - a.completedAt);
  return merged.slice(0, 120);
}

export interface LegacyWorkoutClaimStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function canClaimLegacyWorkoutData(
  storage: LegacyWorkoutClaimStorage,
  scopeKey: string,
  ownerKey = 'stryven-six-day-workout-owner-v1',
): boolean {
  const existingOwner = storage.getItem(ownerKey);
  if (!existingOwner) {
    storage.setItem(ownerKey, scopeKey);
    return true;
  }
  return existingOwner === scopeKey;
}
