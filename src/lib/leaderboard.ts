import { getRankByXp, type RankId } from '../data/ranks';
import type { AppState } from '../store/types';
import { calculateWeeklyXp, getWeekKey } from './streak';
import { countTotalCompletedQuests } from './progression';

export type LeaderboardMode = 'global' | 'weekly' | 'streak';

export interface RawLeaderboardRow {
  user_id?: string | null;
  device_id?: string | null;
  username?: string | null;
  avatar?: string | null;
  xp?: number | null;
  weekly_xp?: number | null;
  week_key?: string | null;
  level?: number | null;
  total_points?: number | null;
  streak?: number | null;
  best_streak?: number | null;
  discipline_score?: number | null;
  tasks_completed?: number | null;
  rank_id?: string | null;
  rank_name?: string | null;
  rank_emoji?: string | null;
  aura_color?: string | null;
  updated_at?: string | null;
}

export interface LeaderboardEntry {
  id: string;
  userId: string | null;
  username: string;
  avatar: string;
  xp: number;
  weeklyXp: number;
  weekKey: string;
  level: number;
  streak: number;
  bestStreak: number;
  tasksCompleted: number;
  disciplineScore: number;
  rankId: RankId;
  rankName: string;
  rankEmoji: string;
  auraColor: string;
  updatedAt: string;
  rankPosition: number;
  isCurrentUser: boolean;
}

export interface LeaderboardPage {
  items: LeaderboardEntry[];
  page: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
}

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;

export function sanitizeAvatar(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '🐺';
  if (/^https:\/\//i.test(trimmed) || SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  if (/^(?:javascript|data|vbscript|http):/i.test(trimmed)) {
    return '🐺';
  }
  return trimmed.slice(0, 12);
}

export function sanitizeHexColor(raw: string | null | undefined, fallback = '#ff7a18'): string {
  const trimmed = (raw ?? '').trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function sanitizeUsername(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return 'Hunter';
  return trimmed.slice(0, 24);
}

function safeNonNegInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.floor(num));
}

export function normalizeLeaderboardRows(
  rows: ReadonlyArray<RawLeaderboardRow>,
  currentWeekKey: string,
  currentUserId: string | null,
): LeaderboardEntry[] {
  const deduped = new Map<string, LeaderboardEntry>();

  rows.forEach((row, idx) => {
    const userId = row.user_id?.trim() || null;
    const id = userId || row.device_id?.trim() || `row-${idx}`;
    const xp = safeNonNegInt(row.xp, 0);
    const rank = getRankByXp(xp);
    const level = Math.max(1, safeNonNegInt(row.level, 1));
    const streak = safeNonNegInt(row.streak, 0);
    const bestStreak = Math.max(streak, safeNonNegInt(row.best_streak, streak));
    const rowWeek = (row.week_key ?? '').trim();
    const rawWeekly = safeNonNegInt(row.weekly_xp, 0);
    const weeklyXp = !rowWeek || rowWeek === currentWeekKey ? rawWeekly : 0;

    deduped.set(id, {
      id,
      userId,
      username: sanitizeUsername(row.username),
      avatar: sanitizeAvatar(row.avatar),
      xp,
      weeklyXp,
      weekKey: rowWeek || currentWeekKey,
      level,
      streak,
      bestStreak,
      tasksCompleted: safeNonNegInt(row.tasks_completed, 0),
      disciplineScore: Math.min(100, safeNonNegInt(row.discipline_score, 0)),
      rankId: rank.id,
      rankName: rank.name,
      rankEmoji: rank.emoji,
      auraColor: sanitizeHexColor(row.aura_color, rank.color),
      updatedAt: row.updated_at || new Date(0).toISOString(),
      rankPosition: idx + 1,
      isCurrentUser: Boolean(currentUserId && userId === currentUserId),
    });
  });

  return Array.from(deduped.values());
}

export function sortLeaderboardEntries(
  entries: ReadonlyArray<LeaderboardEntry>,
  mode: LeaderboardMode,
): LeaderboardEntry[] {
  const copy = entries.map((entry) => ({ ...entry }));
  copy.sort((a, b) => {
    if (mode === 'weekly') {
      if (b.weeklyXp !== a.weeklyXp) return b.weeklyXp - a.weeklyXp;
      if (b.xp !== a.xp) return b.xp - a.xp;
      if (b.streak !== a.streak) return b.streak - a.streak;
    } else if (mode === 'streak') {
      if (b.streak !== a.streak) return b.streak - a.streak;
      if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
      if (b.xp !== a.xp) return b.xp - a.xp;
    } else {
      if (b.xp !== a.xp) return b.xp - a.xp;
      if (b.level !== a.level) return b.level - a.level;
      if (b.streak !== a.streak) return b.streak - a.streak;
    }
    if (b.tasksCompleted !== a.tasksCompleted) return b.tasksCompleted - a.tasksCompleted;
    return a.username.localeCompare(b.username);
  });

  return copy.map((entry, index) => ({
    ...entry,
    rankPosition: index + 1,
  }));
}

export function paginateLeaderboard(
  entries: ReadonlyArray<LeaderboardEntry>,
  requestedPage: number,
  pageSize = 10,
): LeaderboardPage {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalCount = entries.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(requestedPage || 1)));
  const start = (page - 1) * safeSize;
  return {
    items: entries.slice(start, start + safeSize),
    page,
    pageSize: safeSize,
    totalPages,
    totalCount,
  };
}

export function findCurrentUserEntry(sortedEntries: ReadonlyArray<LeaderboardEntry>): LeaderboardEntry | null {
  return sortedEntries.find((entry) => entry.isCurrentUser) ?? null;
}

export function buildLocalPreviewEntry(
  state: AppState,
  userId: string | null,
  todayKey: string,
): LeaderboardEntry {
  const rank = getRankByXp(state.xp);
  const weekKey = getWeekKey(todayKey);
  const weeklyXp = calculateWeeklyXp(state.history, todayKey, state.dailyXp);
  const totalQuests = countTotalCompletedQuests(state);
  return {
    id: userId || 'local-hunter',
    userId,
    username: sanitizeUsername(state.username),
    avatar: sanitizeAvatar(state.avatar),
    xp: Math.max(0, Math.floor(state.xp)),
    weeklyXp,
    weekKey,
    level: Math.max(1, Math.floor(state.level)),
    streak: Math.max(0, Math.floor(state.streak)),
    bestStreak: Math.max(state.streak, state.bestStreak),
    tasksCompleted: totalQuests,
    disciplineScore: state.history.length ? state.history[state.history.length - 1].disciplineScore : 0,
    rankId: rank.id,
    rankName: rank.name,
    rankEmoji: rank.emoji,
    auraColor: sanitizeHexColor(rank.color),
    updatedAt: new Date().toISOString(),
    rankPosition: 1,
    isCurrentUser: true,
  };
}
