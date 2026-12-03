import type { AppState, DayRecord } from '../store/types';

export interface StreakDayCell {
  date: string;
  dayNumber: string;
  weekday: string;
  active: boolean;
  fullClear: boolean;
  workout: boolean;
  xpGained: number;
  questsCount: number;
  isToday: boolean;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function getLocalDateKey(date = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const year = parts.find((p) => p.type === 'year')?.value;
      const month = parts.find((p) => p.type === 'month')?.value;
      const day = parts.find((p) => p.type === 'day')?.value;
      if (year && month && day) return `${year}-${month}-${day}`;
    } catch {
      // Fallback to local wall-clock date if an invalid timeZone is supplied.
    }
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseCalendarDateUtc(key: string | null | undefined): number | null {
  if (!key) return null;
  const match = DATE_KEY_RE.exec(key.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

/**
 * Computes exact integer calendar days from earlierKey -> laterKey using UTC date
 * boundaries, so DST transitions (23h / 25h days) never skew streak diffs.
 */
export function diffCalendarDays(earlierKey: string | null | undefined, laterKey: string | null | undefined): number | null {
  const a = parseCalendarDateUtc(earlierKey);
  const b = parseCalendarDateUtc(laterKey);
  if (a === null || b === null) return null;
  return Math.round((b - a) / MS_PER_DAY);
}

export function shiftCalendarDate(baseKey: string, deltaDays: number): string {
  const utc = parseCalendarDateUtc(baseKey);
  if (utc === null) return baseKey;
  const d = new Date(utc + deltaDays * MS_PER_DAY);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getWeekStartKey(dateKey: string): string {
  const utc = parseCalendarDateUtc(dateKey);
  if (utc === null) return dateKey;
  const d = new Date(utc);
  // Monday = 0 ... Sunday = 6
  const mondayOffset = (d.getUTCDay() + 6) % 7;
  return shiftCalendarDate(dateKey, -mondayOffset);
}

export function getWeekKey(dateKey: string): string {
  const utc = parseCalendarDateUtc(dateKey);
  if (utc === null) return 'unknown';
  const d = new Date(utc);
  // ISO-8601 week key
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const weekNo = Math.ceil(((d.getTime() - yearStart) / MS_PER_DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function applyDailyStreakActivity(
  state: Pick<AppState, 'streak' | 'bestStreak' | 'lastActiveDate' | 'streakShield'>,
  todayKey: string,
): { streak: number; bestStreak: number; lastActiveDate: string; streakShield: number; incremented: boolean } {
  const currentStreak = Math.max(0, Math.floor(state.streak || 0));
  const currentBest = Math.max(currentStreak, Math.floor(state.bestStreak || 0));
  const currentShields = Math.max(0, Math.floor(state.streakShield || 0));

  // Duplicate event prevention: only one streak increment per calendar day.
  if (state.lastActiveDate === todayKey) {
    return {
      streak: currentStreak,
      bestStreak: currentBest,
      lastActiveDate: todayKey,
      streakShield: currentShields,
      incremented: false,
    };
  }

  const diff = diffCalendarDays(state.lastActiveDate, todayKey);

  // Backward clock/timezone shift (lastActiveDate is tomorrow relative to local clock):
  // do not double-increment or lose existing progress.
  if (diff !== null && diff < 0) {
    return {
      streak: currentStreak,
      bestStreak: currentBest,
      lastActiveDate: state.lastActiveDate || todayKey,
      streakShield: currentShields,
      incremented: false,
    };
  }

  // First-ever recorded activity or consecutive next day.
  if (diff === null || diff === 1 || currentStreak === 0) {
    const nextStreak = currentStreak + 1;
    return {
      streak: nextStreak,
      bestStreak: Math.max(currentBest, nextStreak),
      lastActiveDate: todayKey,
      streakShield: currentShields,
      incremented: true,
    };
  }

  // Missed exactly one full day (diff === 2) while holding a shield.
  if (diff === 2 && currentShields > 0) {
    const nextStreak = currentStreak + 1;
    return {
      streak: nextStreak,
      bestStreak: Math.max(currentBest, nextStreak),
      lastActiveDate: todayKey,
      streakShield: currentShields - 1,
      incremented: true,
    };
  }

  // Gap of >= 2 days without enough shield protection: start fresh at 1 today.
  return {
    streak: 1,
    bestStreak: Math.max(currentBest, 1),
    lastActiveDate: todayKey,
    streakShield: currentShields,
    incremented: true,
  };
}

export function reconcileDailyResetStreak(
  state: Pick<AppState, 'streak' | 'bestStreak' | 'lastActiveDate' | 'streakShield'>,
  todayKey: string,
): { streak: number; bestStreak: number; lastActiveDate: string | null; streakShield: number } {
  const currentStreak = Math.max(0, Math.floor(state.streak || 0));
  const currentBest = Math.max(currentStreak, Math.floor(state.bestStreak || 0));
  let shields = Math.max(0, Math.floor(state.streakShield || 0));
  const existingLastActive = state.lastActiveDate ?? null;

  if (!existingLastActive || currentStreak === 0) {
    return { streak: currentStreak, bestStreak: currentBest, lastActiveDate: existingLastActive, streakShield: shields };
  }

  const diff = diffCalendarDays(existingLastActive, todayKey);
  if (diff === null || diff <= 1) {
    return { streak: currentStreak, bestStreak: currentBest, lastActiveDate: existingLastActive, streakShield: shields };
  }

  if (diff === 2 && shields > 0) {
    shields -= 1;
    return {
      streak: currentStreak,
      bestStreak: currentBest,
      lastActiveDate: shiftCalendarDate(todayKey, -1),
      streakShield: shields,
    };
  }

  return { streak: 0, bestStreak: currentBest, lastActiveDate: existingLastActive, streakShield: shields };
}

export function buildStreakCalendar(
  history: ReadonlyArray<DayRecord>,
  todayKey: string,
  lastActiveDate: string | null,
  days = 28,
): StreakDayCell[] {
  const count = Math.max(1, Math.min(90, Math.floor(days)));
  const map = new Map<string, DayRecord>();
  for (const record of history) {
    if (record?.date) map.set(record.date, record);
  }

  const cells: StreakDayCell[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = shiftCalendarDate(todayKey, -offset);
    const utc = parseCalendarDateUtc(date);
    const rec = map.get(date);
    const questsCount = rec
      ? Object.values(rec.coreCompleted ?? {}).filter(Boolean).length +
        Object.values(rec.customCompleted ?? {}).filter(Boolean).length
      : 0;
    const xpGained = Math.max(0, rec?.xpGained ?? 0);
    const workout = Boolean(rec?.workoutCompleted);
    const active = Boolean(
      questsCount > 0 || xpGained > 0 || workout || (lastActiveDate && lastActiveDate === date),
    );
    const d = utc !== null ? new Date(utc) : new Date();
    cells.push({
      date,
      dayNumber: date.slice(-2),
      weekday: d.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }),
      active,
      fullClear: Boolean(rec?.allMainDone),
      workout,
      xpGained,
      questsCount,
      isToday: date === todayKey,
    });
  }
  return cells;
}

export function calculateWeeklyXp(
  history: ReadonlyArray<DayRecord>,
  todayKey: string,
  dailyXp: number,
): number {
  const weekStart = getWeekStartKey(todayKey);
  let total = 0;
  let sawToday = false;

  for (const rec of history) {
    if (!rec?.date) continue;
    if (rec.date >= weekStart && rec.date <= todayKey) {
      if (rec.date === todayKey) {
        sawToday = true;
        total += Math.max(0, Math.max(rec.xpGained ?? 0, dailyXp));
      } else {
        total += Math.max(0, rec.xpGained ?? 0);
      }
    }
  }

  if (!sawToday) {
    total += Math.max(0, dailyXp);
  }
  return Math.max(0, Math.floor(total));
}
