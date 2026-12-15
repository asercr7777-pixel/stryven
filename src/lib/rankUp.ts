import { getRankByXp, getRankIndex, type Rank } from '../data/ranks';

export interface RankUpEvaluation {
  shouldCelebrate: boolean;
  previousRank: Rank;
  currentRank: Rank;
  xp: number;
  key: string;
}

export interface EvaluateRankUpInput {
  prevXp: number;
  nextXp: number;
  userId?: string | null;
  isHydrating?: boolean;
  cloudRequired?: boolean;
  cloudLoaded?: boolean;
  celebratedKeys?: ReadonlySet<string>;
}

const STORAGE_PREFIX = 'stryven-rank-celebrated:';
const inMemoryCelebrated = new Set<string>();

export function buildRankCelebrationKey(userId: string | null | undefined, rankId: string): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'local';
  return `${scope}:${rankId}`;
}

export function evaluateRankUpTransition({
  prevXp,
  nextXp,
  userId = null,
  isHydrating = false,
  cloudRequired = false,
  cloudLoaded = true,
  celebratedKeys = inMemoryCelebrated,
}: EvaluateRankUpInput): RankUpEvaluation {
  const safePrevXp = Number.isFinite(prevXp) ? Math.max(0, prevXp) : 0;
  const safeNextXp = Number.isFinite(nextXp) ? Math.max(0, nextXp) : 0;

  const previousRank = getRankByXp(safePrevXp);
  const currentRank = getRankByXp(safeNextXp);
  const key = buildRankCelebrationKey(userId, currentRank.id);

  if (isHydrating) {
    return { shouldCelebrate: false, previousRank, currentRank, xp: safeNextXp, key };
  }
  if (cloudRequired && !cloudLoaded) {
    return { shouldCelebrate: false, previousRank, currentRank, xp: safeNextXp, key };
  }
  if (safeNextXp <= safePrevXp) {
    return { shouldCelebrate: false, previousRank, currentRank, xp: safeNextXp, key };
  }
  const prevIdx = getRankIndex(previousRank.id);
  const nextIdx = getRankIndex(currentRank.id);
  if (nextIdx <= prevIdx || currentRank.id === previousRank.id) {
    return { shouldCelebrate: false, previousRank, currentRank, xp: safeNextXp, key };
  }
  if (celebratedKeys.has(key)) {
    return { shouldCelebrate: false, previousRank, currentRank, xp: safeNextXp, key };
  }

  return {
    shouldCelebrate: true,
    previousRank,
    currentRank,
    xp: safeNextXp,
    key,
  };
}

export function wasRankCelebrated(key: string): boolean {
  if (inMemoryCelebrated.has(key)) return true;
  if (typeof sessionStorage === 'undefined') return false;
  try {
    const stored = sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (stored === '1') {
      inMemoryCelebrated.add(key);
      return true;
    }
  } catch {
    /* ignore private browsing restrictions */
  }
  return false;
}

export function markRankCelebrated(key: string): void {
  inMemoryCelebrated.add(key);
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, '1');
  } catch {
    /* ignore */
  }
}

export function clearSessionRankCelebrations(userId?: string | null): void {
  if (!userId) {
    inMemoryCelebrated.clear();
  } else {
    const prefix = `${userId}:`;
    for (const k of Array.from(inMemoryCelebrated)) {
      if (k.startsWith(prefix)) inMemoryCelebrated.delete(k);
    }
  }
  if (typeof sessionStorage === 'undefined') return;
  try {
    const prefix = userId ? `${STORAGE_PREFIX}${userId}:` : STORAGE_PREFIX;
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(prefix)) sessionStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}
