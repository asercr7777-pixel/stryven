import { sanitizeDayIndex } from './progression';

export interface ActiveWorkoutSessionSnapshot {
  active: number;
  elapsed: number;
  startedAt: number | null;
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

  if (active === 0 && elapsed === 0 && startedAt === null) {
    return null;
  }

  return JSON.stringify({ active, elapsed, startedAt });
}

export function parseWorkoutSessionState(
  raw: string | null,
  totalDays = 6,
): ActiveWorkoutSessionSnapshot {
  if (!raw) return { active: 0, elapsed: 0, startedAt: null };
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    return {
      active: sanitizeDayIndex(value?.active, totalDays),
      elapsed:
        typeof value?.elapsed === 'number' && Number.isFinite(value.elapsed)
          ? Math.max(0, Math.floor(value.elapsed))
          : 0,
      startedAt:
        typeof value?.startedAt === 'number' && Number.isFinite(value.startedAt)
          ? value.startedAt
          : null,
    };
  } catch {
    return { active: 0, elapsed: 0, startedAt: null };
  }
}
