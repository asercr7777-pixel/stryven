import { createContext, useContext, useEffect, useReducer } from 'react';
import type {
  AppState,
  DropResult,
  InventoryItem,
  WorkoutSessionRecord,
  MainTask,
  AccessibilitySettings,
  PrivacySettings,
} from './types';
import { createDefaultState, levelFromXp, todayStr, uid, nowWeekKey, STORAGE_KEY } from './defaults';
import { DAILY_CHALLENGES, DAILY_LOGIN_REWARDS, SPIN_REWARDS, WEEKLY_MISSIONS } from '../data/tasks';
import { DAILY_XP_CAP } from '../data/rewards';
import { RANKS, getRankByXp, getRankIndex } from '../data/ranks';
import { getClaimableRankIds } from '../lib/rankRewards';
import {
  clearSessionRankCelebrations,
  evaluateRankUpTransition,
  markRankCelebrated,
  wasRankCelebrated,
} from '../lib/rankUp';
import {
  calculateStudySessionXp,
  DEFAULT_STUDY_GOALS,
  hasCompletedStudyLocalId,
  MAX_STUDY_SESSION_SECONDS,
  normalizeStudyGoals,
  reconcileStudySessionsFromCloud,
  sanitizeStudyColor,
  STUDY_ACTIVE_TIMER_STORAGE_KEY,
  type StudyGoals,
  type StudySession,
} from '../lib/study';
import { AURAS, RARITY_META, WEAPONS, TITLES, type Rarity } from '../data/collections';
import { DUNGEONS, SECRET_DUNGEONS, BOSS_DUNGEON } from '../data/dungeons';
import { BOSS_CHALLENGES } from '../data/challenges';
import { playSound } from '../lib/sound';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  capCustomTaskXp,
  capTaskXp,
  calculateDailyXpAward,
  calculateDisciplineScoreFromTasks,
  countTotalCompletedQuests,
  evaluateRequirement,
  isCanonicalCoreTask,
  isMissingRpcError,
  isMissingSchemaError,
  MAX_CUSTOM_TASKS,
  MAX_WORKOUT_SESSION_SECONDS,
  resolveCanonicalMainTaskPoints,
  sanitizeCssHexColor,
  sanitizeMediaOrStoragePath,
  sanitizeMediaUrl,
  snapshotFromState,
} from '../lib/progression';
import { applyDailyStreakActivity, reconcileDailyResetStreak } from '../lib/streak';
import { ALL_CHAPTERS, getTotalChapters } from '../data/story';
import { getChestById } from '../data/chests';
import { getBattlePassReward } from '../data/battlepass';
import {
  emitShadowAchievement,
  STREAK_MILESTONES,
  WORKOUT_MILESTONES,
} from '../lib/shadow/events';
import { getMilestoneById, type Milestone } from '../data/milestones';
import {
  consumePrefQueueKeys,
  enqueueSyncOp,
  enqueueSyncOpRecord,
  getCombinedSyncSnapshot,
  getRpcDedupeKey,
  hasPendingPrefOps,
  isNetworkSyncError,
  markSyncOpFailure,
  readPrefLocalUpdatedAt,
  readSyncQueue,
  removeSyncOp,
  reportDomainSync,
  resolveLwwTimestamp,
  setActiveSyncUser,
  shouldPreserveLocalProgressionSnapshot,
  subscribeSyncSnapshot,
  SYNC_RETRY_REQUEST_EVENT,
  type DomainSyncState,
  type SyncSnapshot,
  writePrefLocalUpdatedAt,
} from '../lib/sync';
import {
  getCoreTaskDispatchFeedback,
  isTransientProgressionError,
  type ProgressionDispatchResult,
} from '../lib/progressionDispatch';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineDb';
import { toast } from '../components/ui/Toast';
import { triggerConfetti } from '../components/ui/Confetti';

const ALL_STORY_CHAPTER_COUNT = getTotalChapters();
const VALID_STORY_MISSION_IDS = new Set([
  ...ALL_CHAPTERS.flatMap((chapter) => chapter.missions.map((mission) => mission.id)),
  ...ALL_CHAPTERS.map((chapter) => `boss_${chapter.boss.id}`),
]);
const VALID_STORY_BOSS_IDS = new Set(ALL_CHAPTERS.map((chapter) => chapter.boss.id));
const VALID_STORY_LORE_IDS = new Set(
  ALL_CHAPTERS.flatMap((chapter) => (chapter.boss.rewardLore ? [chapter.boss.rewardLore] : [])),
);

let globalState: AppState = createDefaultState();
let cloudLoadGeneration = 0;
let globalCloudLoaded = false;
let globalCloudError: string | null = null;
let globalUserId: string | null = null;
let dailyResetDone = false;
let saveTimer: number | null = null;
let leaderboardSyncTimer: number | null = null;
let pendingPrefPatch: Record<string, unknown> = {};
let cloudQueue: Promise<void> = Promise.resolve();
let replayInFlight: Promise<void> | null = null;
let missingDispatchRpc = false;
let missingPreferencesRpc = false;
let missingLeaderboardSyncRpc = false;
let missingStudyCloudSchema = false;

function updateStoreSyncStatus(override?: Partial<DomainSyncState>) {
  const missingMigration = missingDispatchRpc || missingPreferencesRpc || missingLeaderboardSyncRpc;
  if (override) {
    reportDomainSync('store', {
      missingMigration,
      ...override,
    });
    return;
  }
  const queue = readSyncQueue(globalUserId);
  const hasPendingStoreOps =
    Object.keys(pendingPrefPatch).length > 0 ||
    queue.some((op) => op.kind === 'prefs' || op.kind === 'rpc');

  if (missingMigration) {
    reportDomainSync('store', {
      status: 'error',
      missingMigration: true,
      lastError: 'Database migration required for full cloud sync',
      detail: 'Database migration required',
    });
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    reportDomainSync('store', {
      status: 'offline',
      missingMigration: false,
      detail: hasPendingStoreOps ? 'Offline · changes queued' : 'Offline · changes will queue',
    });
    return;
  }
  if (hasPendingStoreOps) {
    reportDomainSync('store', {
      status: 'pending',
      missingMigration: false,
      detail: 'Pending account sync…',
    });
    return;
  }
  if (!isSupabaseConfigured()) {
    reportDomainSync('store', {
      status: 'local',
      missingMigration: false,
      lastError: null,
      detail: 'Local workspace · not cloud-synced',
    });
    return;
  }
  reportDomainSync('store', {
    status: 'saved',
    missingMigration: false,
    lastError: null,
    detail: 'All changes synced',
    lastSyncedAt: Date.now(),
  });
}

function updateQueuedOpError(userId: string, opId: string | null, lastError?: string) {
  if (opId && lastError) {
    markSyncOpFailure(userId, opId, lastError);
  }
  writeScopedFallbackState(userId, globalState);
  updateStoreSyncStatus();
}

async function replayPendingProgressionActions(userId: string): Promise<void> {
  if (!isSupabaseConfigured() || !globalCloudLoaded || userId !== globalUserId) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    updateStoreSyncStatus();
    return;
  }
  if (replayInFlight) return replayInFlight;

  replayInFlight = (async () => {
    try {
      const queue = readSyncQueue(userId);
      const pendingPrefs = queue.filter((item) => item.kind === 'prefs');
      for (const prefOp of pendingPrefs) {
        if (userId !== globalUserId || !globalCloudLoaded) return;
        const ok = await savePreferencesRpcInternal(prefOp.payload);
        if (!ok) return;
      }

      const pendingRpcs = readSyncQueue(userId).filter((item) => item.kind === 'rpc');
      for (const item of pendingRpcs) {
        if (userId !== globalUserId || !globalCloudLoaded) return;
        const { data, error } = await supabase.rpc('dispatch_stryven_action', {
          p_action: item.action,
          p_payload: item.payload,
          p_today_key: item.todayKey || todayStr(),
        });
        if (error) {
          if (isMissingRpcError(error, 'dispatch_stryven_action')) {
            missingDispatchRpc = true;
            updateStoreSyncStatus({
              status: 'error',
              missingMigration: true,
              lastError: error.message,
              detail: 'Database migration required',
            });
            return;
          }
          if (isTransientProgressionError(error)) {
            markSyncOpFailure(userId, item.id, error.message);
            updateStoreSyncStatus({
              status: isNetworkSyncError(error) ? 'offline' : 'error',
              lastError: error.message,
            });
            return;
          }
          // Deterministic server rejection (e.g. expired date or duplicate): remove stuck op
          console.warn('[STRYVEN] Dropping rejected queued action:', item.action, error.message);
          removeSyncOp(userId, item.id);
          continue;
        }
        if (data && typeof data === 'object' && userId === globalUserId) {
          applyServerStateSlice(data as AppState);
          writeScopedFallbackState(userId, globalState);
        }
        removeSyncOp(userId, item.id);
      }
      updateStoreSyncStatus();
    } finally {
      replayInFlight = null;
    }
  })();

  return replayInFlight;
}
const listeners = new Set<() => void>();

const SERVER_AUTHORITATIVE_KEYS: (keyof AppState)[] = [
  'xp',
  'level',
  'coins',
  'totalPoints',
  'dailyXp',
  'dailyPoints',
  'dailyCap',
  'lastDailyResetDate',
  'streak',
  'bestStreak',
  'lastActiveDate',
  'streakShield',
  'coreCompleted',
  'customCompleted',
  'history',
  'workoutsCompletedToday',
  'workoutRewardsClaimedToday',
  'lastWorkoutDate',
  'workoutSessions',
  'totalWorkoutSeconds',
  'studySessions',
  'totalStudySeconds',
  'studyDailyXpDate',
  'dailyStudyXp',
  'dailyChallengeIds',
  'dailyChallengeCompleted',
  'dailyChallengeDate',
  'weeklyMissionIds',
  'weeklyMissionCompleted',
  'weeklyMissionWeek',
  'inventory',
  'achievements',
  'doubleXpUntil',
  'storyCompletedMissions',
  'storyBossDefeated',
  'shadowExtractedBossIds',
  'bossHpRemaining',
  'bossDefeated',
  'chestInventory',
  'battlePassTier',
  'battlePassXp',
  'battlePassPremium',
  'battlePassClaimedFree',
  'battlePassClaimedPremium',
  'lastFortuneDate',
  'lastFortuneLuck',
  'lastFortuneQuote',
  'milestoneClaimed',
  'prestigeLevel',
  'prestigeMultiplier',
  'rankRewardsClaimed',
  'dungeonsCleared',
  'dungeonClearedToday',
  'lastDungeonDate',
];

function notify() {
  listeners.forEach((l) => l());
}

function shadowXpMultiplier(s: AppState) {
  return 1 + Math.min(0.15, (s.shadowExtractedBossIds?.length ?? 0) * 0.01);
}

function pickValidRecord<T>(record: Record<string, T> | undefined, validIds: Set<string>): Record<string, T> {
  if (!record) return {};
  return Object.fromEntries(Object.entries(record).filter(([id]) => validIds.has(id)));
}

function pickValidArray(values: string[] | undefined, validIds: Set<string>): string[] {
  if (!values) return [];
  return values.filter((id, index, arr) => validIds.has(id) && arr.indexOf(id) === index);
}

function sanitizeAvatarValue(raw: unknown, fallback = '🐺'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (/^(?:https?:|data:|blob:|javascript:)/i.test(trimmed)) {
    return sanitizeMediaUrl(trimmed, 'image') ?? fallback;
  }
  return trimmed.slice(0, 16);
}

function normalizeLoadedState(cloudState: AppState, def: AppState): AppState {
  const safeMainTasks =
    cloudState.mainTasks && cloudState.mainTasks.length > 0
      ? cloudState.mainTasks.map((task, index) => ({
          ...task,
          points: capTaskXp(task.points),
          order: Number.isFinite(task.order) ? task.order : index,
        }))
      : def.mainTasks;

  const safeCustomTasks = (cloudState.customTasks ?? []).map((task) => ({
    ...task,
    points: capTaskXp(task.points),
  }));

  const safeCoreCompleted =
    cloudState.mainTasks && cloudState.mainTasks.length > 0
      ? Object.fromEntries(safeMainTasks.map((task) => [task.id, Boolean(cloudState.coreCompleted?.[task.id])]))
      : def.coreCompleted;

  const safeInventory = Array.from(
    new Map(
      (cloudState.inventory ?? []).map((item) => [
        `${item.type}:${item.id}`,
        {
          ...item,
          obtainedAt: Number.isFinite(item.obtainedAt) ? item.obtainedAt : Date.now(),
          favorite: Boolean(item.favorite),
        },
      ]),
    ).values(),
  );

  const normalizedDailyIds = Array.from(
    new Set((cloudState.dailyChallengeIds ?? []).map((id) => (id === 'dungeon_run' ? 'three_quests' : id))),
  );

  const safeXp = Math.max(0, Math.min(100_000_000, Number.isFinite(cloudState.xp) ? cloudState.xp : def.xp));
  const safeStreak = Math.max(0, Math.floor(Number.isFinite(cloudState.streak) ? cloudState.streak : def.streak));
  const safeBestStreak = Math.max(
    safeStreak,
    Math.floor(Number.isFinite(cloudState.bestStreak) ? cloudState.bestStreak : def.bestStreak),
  );

  return {
    ...def,
    ...cloudState,
    xp: safeXp,
    streak: safeStreak,
    bestStreak: safeBestStreak,
    avatar: sanitizeAvatarValue(cloudState.avatar, def.avatar),
    avatarColor: sanitizeCssHexColor(cloudState.avatarColor, def.avatarColor),
    bannerColor: sanitizeCssHexColor(cloudState.bannerColor, def.bannerColor),
    nameColor: cloudState.nameColor ? sanitizeCssHexColor(cloudState.nameColor, '') : '',
    customBackground: sanitizeMediaOrStoragePath(cloudState.customBackground, 'image'),
    backgroundVideo: sanitizeMediaOrStoragePath(cloudState.backgroundVideo, 'video'),
    coins: Math.max(0, Number.isFinite(cloudState.coins) ? cloudState.coins : def.coins),
    totalPoints: Math.max(0, Number.isFinite(cloudState.totalPoints) ? cloudState.totalPoints : def.totalPoints),
    dailyXp: Math.min(DAILY_XP_CAP, Math.max(0, Number.isFinite(cloudState.dailyXp) ? cloudState.dailyXp : 0)),
    dailyPoints: Math.max(0, Number.isFinite(cloudState.dailyPoints) ? cloudState.dailyPoints : 0),
    dailyCap: DAILY_XP_CAP,
    level: levelFromXp(safeXp),
    storyChapter: Math.max(0, Math.min(cloudState.storyChapter ?? 0, ALL_STORY_CHAPTER_COUNT)),
    storyMission: Math.max(0, cloudState.storyMission ?? 0),
    storyCompletedMissions: pickValidRecord(cloudState.storyCompletedMissions, VALID_STORY_MISSION_IDS),
    storyBossDefeated: pickValidRecord(cloudState.storyBossDefeated, VALID_STORY_BOSS_IDS),
    shadowExtractedBossIds: pickValidArray(cloudState.shadowExtractedBossIds, VALID_STORY_BOSS_IDS),
    storyLoreUnlocked: pickValidArray(cloudState.storyLoreUnlocked, VALID_STORY_LORE_IDS),
    storyChoices: cloudState.storyChoices ?? {},
    storyNpcReputation: cloudState.storyNpcReputation ?? {},
    storyAchievements: Array.from(new Set(cloudState.storyAchievements ?? [])),
    dailyChallengeIds: normalizedDailyIds,
    weeklyMissionIds: Array.isArray(cloudState.weeklyMissionIds) ? cloudState.weeklyMissionIds : def.weeklyMissionIds,
    weeklyMissionCompleted: cloudState.weeklyMissionCompleted ?? {},
    weeklyMissionWeek: cloudState.weeklyMissionWeek ?? def.weeklyMissionWeek,
    mainTasks: safeMainTasks,
    coreCompleted: safeCoreCompleted,
    customTasks: safeCustomTasks,
    inventory: safeInventory,
    customCompleted: cloudState.customCompleted ?? {},
    equipped: { ...def.equipped, ...cloudState.equipped },
    notifications: { ...def.notifications, ...cloudState.notifications },
    accessibility: {
      reducedMotion: false,
      highContrast: false,
      compactDensity: false,
      ...(def.accessibility ?? {}),
      ...(cloudState.accessibility ?? {}),
    },
    privacy: {
      showOnLeaderboard: true,
      ...(def.privacy ?? {}),
      ...(cloudState.privacy ?? {}),
    },
    chestInventory: Object.fromEntries(
      Object.entries({ ...def.chestInventory, ...cloudState.chestInventory }).map(([id, count]) => [
        id,
        Math.max(0, Math.floor(Number(count) || 0)),
      ]),
    ),
    bossHpRemaining: cloudState.bossHpRemaining ?? {},
    bossDefeated: cloudState.bossDefeated ?? {},
    workoutRewardsClaimedToday: {
      ...(cloudState.workoutRewardsClaimedToday ?? {}),
      push: cloudState.workoutRewardsClaimedToday?.push ?? false,
      pull: cloudState.workoutRewardsClaimedToday?.pull ?? false,
      leg: cloudState.workoutRewardsClaimedToday?.leg ?? false,
    },
    studyGoals: normalizeStudyGoals(cloudState.studyGoals),
    studySessions: Array.isArray(cloudState.studySessions)
      ? cloudState.studySessions
          .filter((entry): entry is StudySession => Boolean(entry && typeof entry.id === 'string' && Number.isFinite(entry.durationSeconds)))
          .slice(0, 500)
      : def.studySessions,
    totalStudySeconds: Math.max(0, Math.floor(Number(cloudState.totalStudySeconds ?? 0) || 0)),
    studyDailyXpDate: typeof cloudState.studyDailyXpDate === 'string' ? cloudState.studyDailyXpDate : null,
    dailyStudyXp: Math.max(0, Math.floor(Number(cloudState.dailyStudyXp ?? 0) || 0)),
  };
}

function readOfflineState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeLoadedState(JSON.parse(raw) as AppState, createDefaultState());
  } catch {
    return null;
  }
}

function writeOfflineState(state: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Ignore storage quota errors in private mode */
  }
}

function readScopedFallbackState(userId: string): AppState | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY}:${userId}`);
    if (!raw) return null;
    return normalizeLoadedState(JSON.parse(raw) as AppState, createDefaultState());
  } catch {
    return null;
  }
}

function writeScopedFallbackState(userId: string, state: AppState, syncedAt: number | null = null) {
  try {
    localStorage.setItem(`${STORAGE_KEY}:${userId}`, JSON.stringify(state));
  } catch {
    /* Ignore storage quota errors in private mode */
  }
  void saveOfflineSnapshot(userId, 'store', state, syncedAt);
}

function applyServerStateSlice(serverRaw: AppState) {
  const normalized = normalizeLoadedState(serverRaw, createDefaultState());
  const patched = { ...globalState };
  for (const key of SERVER_AUTHORITATIVE_KEYS) {
    (patched as Record<string, unknown>)[key] = normalized[key];
  }
  globalState = patched;
  notify();
}

function setState(updater: (s: AppState) => AppState) {
  globalState = updater(globalState);
  if (!isSupabaseConfigured()) {
    if (globalUserId) {
      writeScopedFallbackState(globalUserId, globalState, null);
    } else {
      writeOfflineState(globalState);
    }
  } else if (globalUserId && (missingDispatchRpc || missingPreferencesRpc)) {
    writeScopedFallbackState(globalUserId, globalState, null);
  }
  notify();
}

async function savePreferencesRpcInternal(patch: Record<string, unknown>): Promise<boolean> {
  if (!isSupabaseConfigured() || !globalUserId) return false;
  const uidAtCall = globalUserId;
  const sentKeys = Object.keys(patch);
  if (missingPreferencesRpc) {
    if (sentKeys.length > 0) {
      enqueueSyncOp(uidAtCall, { kind: 'prefs', payload: patch, lastError: 'Database migration required' });
    }
    writeScopedFallbackState(uidAtCall, globalState);
    updateStoreSyncStatus();
    return true;
  }
  reportDomainSync('store', { status: 'syncing', detail: 'Saving preferences…' });
  try {
    const { data, error } = await supabase.rpc('save_user_preferences', {
      p_patch: patch,
      p_today_key: todayStr(),
    });
    if (error) {
      if (isMissingRpcError(error, 'save_user_preferences')) {
        if (!missingPreferencesRpc) {
          missingPreferencesRpc = true;
          console.warn('[STRYVEN] Cloud preferences RPC awaits database migration; persisting locally.');
        }
        if (sentKeys.length > 0) {
          enqueueSyncOp(uidAtCall, { kind: 'prefs', payload: patch, lastError: error.message });
        }
        writeScopedFallbackState(uidAtCall, globalState);
        updateStoreSyncStatus({ status: 'error', missingMigration: true, lastError: error.message });
        return true;
      }
      console.error('[savePreferences] rpc error:', error);
      if (isTransientProgressionError(error)) {
        if (sentKeys.length > 0) {
          enqueueSyncOp(uidAtCall, { kind: 'prefs', payload: patch, lastError: error.message });
        }
        writeScopedFallbackState(uidAtCall, globalState);
        updateStoreSyncStatus({
          status: isNetworkSyncError(error) ? 'offline' : 'error',
          lastError: error.message,
        });
        return false;
      }
      consumePrefQueueKeys(uidAtCall, sentKeys);
      updateStoreSyncStatus({
        status: 'error',
        lastError: error.message || 'Could not save preferences',
      });
      if ('username' in patch) {
        const msg = String(error.message || '');
        if (
          error.code === '23505' ||
          msg.toLowerCase().includes('already claimed') ||
          msg.toLowerCase().includes('duplicate')
        ) {
          toast({
            title: 'Codename unavailable',
            message: 'That Hunter codename is already claimed by another account.',
            type: 'error',
          });
        } else {
          toast({
            title: 'Could not update codename',
            message: msg || 'Please try another codename.',
            type: 'error',
          });
        }
      }
      return false;
    }
    consumePrefQueueKeys(uidAtCall, sentKeys);
    writePrefLocalUpdatedAt(uidAtCall, Date.now());
    if (uidAtCall === globalUserId && data && typeof data === 'object') {
      const normalized = normalizeLoadedState(data as AppState, createDefaultState());
      const remainingPrefOps = readSyncQueue(uidAtCall).filter((op) => op.kind === 'prefs');
      const queuedPatch = remainingPrefOps.reduce<Record<string, unknown>>(
        (acc, op) => ({ ...acc, ...op.payload }),
        {},
      );
      globalState = { ...normalized, ...queuedPatch, ...Object.fromEntries(Object.entries(pendingPrefPatch)) };
      writeScopedFallbackState(uidAtCall, globalState);
      notify();
    }
    updateStoreSyncStatus();
    return true;
  } catch (err) {
    console.error('[savePreferences] error:', err);
    if (sentKeys.length > 0) {
      enqueueSyncOp(uidAtCall, {
        kind: 'prefs',
        payload: patch,
        lastError: err instanceof Error ? err.message : 'Network error',
      });
    }
    writeScopedFallbackState(uidAtCall, globalState);
    updateStoreSyncStatus({
      status: isNetworkSyncError(err) ? 'offline' : 'error',
      lastError: err instanceof Error ? err.message : 'Could not save preferences',
    });
    return false;
  }
}

async function flushPreferencesInternal(): Promise<boolean> {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!isSupabaseConfigured() || !globalCloudLoaded || !globalUserId) return false;
  const keys = Object.keys(pendingPrefPatch);
  if (keys.length === 0) return true;
  const snapshot = { ...pendingPrefPatch };
  pendingPrefPatch = {};
  return savePreferencesRpcInternal(snapshot);
}

function queuePreferencePatch(patch: Record<string, unknown>) {
  if (!isSupabaseConfigured() || !globalCloudLoaded || !globalUserId) return;
  const now = Date.now();
  writePrefLocalUpdatedAt(globalUserId, now);
  enqueueSyncOp(globalUserId, { kind: 'prefs', payload: patch, updatedAt: now });
  writeScopedFallbackState(globalUserId, globalState);
  pendingPrefPatch = { ...pendingPrefPatch, ...patch };
  updateStoreSyncStatus();
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    cloudQueue = cloudQueue.then(() => flushPreferencesInternal().then(() => undefined));
  }, 900);
}

function flushSave() {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (globalCloudLoaded && globalUserId && Object.keys(pendingPrefPatch).length > 0) {
    cloudQueue = cloudQueue.then(() => flushPreferencesInternal().then(() => undefined));
  }
}

function rollbackLocalWorkoutEntry(localId: string) {
  try {
    const scopeKey = globalUserId || 'offline-hunter';
    for (const key of [`stryven-workout-history-v1:${scopeKey}`, 'stryven-workout-history-v1']) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const filtered = parsed.filter((entry: { id?: string }) => entry?.id !== localId);
      localStorage.setItem(key, JSON.stringify(filtered));
    }
    window.dispatchEvent(new Event('stryven-workout-history-updated'));
  } catch {
    /* Ignore storage errors */
  }
}

function rollbackLocalStudyEntry(localId: string) {
  const existing = (globalState.studySessions ?? []).find(
    (entry) => entry.localId === localId || entry.id === localId,
  );
  if (!existing) return;
  globalState = {
    ...globalState,
    studySessions: (globalState.studySessions ?? []).filter(
      (entry) => entry.localId !== localId && entry.id !== localId,
    ),
    totalStudySeconds: Math.max(0, (globalState.totalStudySeconds ?? 0) - Math.max(0, existing.durationSeconds)),
    dailyStudyXp:
      globalState.studyDailyXpDate === existing.dateKey
        ? Math.max(0, (globalState.dailyStudyXp ?? 0) - Math.max(0, existing.xpAwarded))
        : (globalState.dailyStudyXp ?? 0),
  };
  notify();
}

function dispatchProgressionAction(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<ProgressionDispatchResult> {
  if (!isSupabaseConfigured() || !globalUserId) {
    return Promise.resolve({ status: 'local', queued: false });
  }
  const uidAtCall = globalUserId;
  const todayKey = todayStr();
  const enqueueResult = enqueueSyncOpRecord(uidAtCall, {
    kind: 'rpc',
    action,
    payload,
    todayKey,
    lastError: missingDispatchRpc ? 'Database migration required' : undefined,
  });

  if (!enqueueResult.written) {
    toast({
      title: 'Action not saved',
      message: 'Local browser storage is full. Free space before syncing new progress.',
      type: 'error',
    });
    return Promise.resolve({
      status: 'failed',
      queued: false,
      reason: 'Local browser storage is full.',
    });
  }

  const queuedOpId = enqueueResult.opId;
  const targetDedupeKey = getRpcDedupeKey(action, todayKey, payload);
  const removeMatchedQueuedOp = () => {
    const queue = readSyncQueue(uidAtCall);
    const matched =
      (queuedOpId ? queue.find((op) => op.id === queuedOpId) : undefined) ??
      (targetDedupeKey
        ? queue.find(
            (op) =>
              op.kind === 'rpc' &&
              getRpcDedupeKey(op.action, op.todayKey, op.payload) === targetDedupeKey,
          )
        : undefined);
    if (matched) removeSyncOp(uidAtCall, matched.id);
  };

  writeScopedFallbackState(uidAtCall, globalState);

  if (missingDispatchRpc) {
    updateStoreSyncStatus();
    return Promise.resolve({
      status: 'queued',
      queued: true,
      reason: 'Database migration required',
    });
  }

  updateStoreSyncStatus({ status: 'syncing', detail: 'Syncing progression…' });

  const actionPromise = cloudQueue.then(async (): Promise<ProgressionDispatchResult> => {
    if (uidAtCall !== globalUserId) {
      return { status: 'failed', queued: false, reason: 'Account switched' };
    }
    if (missingDispatchRpc) {
      updateStoreSyncStatus();
      return { status: 'queued', queued: true, reason: 'Database migration required' };
    }

    const hasPendingPreferences = Object.keys(pendingPrefPatch).length > 0;
    const preferencesSaved = await flushPreferencesInternal();
    if (hasPendingPreferences && !preferencesSaved) {
      updateStoreSyncStatus();
      return { status: 'queued', queued: true, reason: 'Waiting for preferences sync' };
    }

    try {
      const { data, error } = await supabase.rpc('dispatch_stryven_action', {
        p_action: action,
        p_payload: payload,
        p_today_key: todayKey,
      });
      if (error) {
        if (isMissingRpcError(error, 'dispatch_stryven_action')) {
          if (!missingDispatchRpc) {
            missingDispatchRpc = true;
            console.warn(
              '[STRYVEN] Cloud progression RPC (dispatch_stryven_action) awaits database migration; queuing locally.',
            );
          }
          updateQueuedOpError(uidAtCall, queuedOpId, error.message);
          return { status: 'queued', queued: true, reason: error.message };
        }

        console.error(`[dispatch:${action}] rpc error:`, error);
        if (isTransientProgressionError(error)) {
          updateQueuedOpError(uidAtCall, queuedOpId, error.message);
          return { status: 'queued', queued: true, reason: error.message };
        }

        removeMatchedQueuedOp();

        if (action === 'save_workout_session') {
          const meta = payload.metadata as Record<string, unknown> | undefined;
          if (typeof meta?.localId === 'string') rollbackLocalWorkoutEntry(meta.localId);
        }

        toast({
          title: 'Action not saved',
          message: error.message || 'The server rejected this action. Your verified progress has been restored.',
          type: 'error',
        });

        const { data: fresh } = await supabase
          .from('user_state')
          .select('state')
          .eq('user_id', uidAtCall)
          .maybeSingle();
        if (uidAtCall === globalUserId && fresh?.state) {
          applyServerStateSlice(fresh.state as AppState);
          if (action === 'complete_study_session' && typeof payload.localId === 'string') {
            rollbackLocalStudyEntry(payload.localId);
          }
          writeScopedFallbackState(uidAtCall, globalState);
        } else if (uidAtCall === globalUserId && action === 'complete_study_session' && typeof payload.localId === 'string') {
          rollbackLocalStudyEntry(payload.localId);
          writeScopedFallbackState(uidAtCall, globalState);
        }
        updateStoreSyncStatus();
        return {
          status: 'rejected',
          queued: false,
          reason: error.message || 'Rejected by server',
        };
      }

      removeMatchedQueuedOp();

      if (uidAtCall === globalUserId && data && typeof data === 'object') {
        applyServerStateSlice(data as AppState);
        writeScopedFallbackState(uidAtCall, globalState);
      }
      updateStoreSyncStatus();
      return { status: 'confirmed', queued: false };
    } catch (err) {
      console.error(`[dispatch:${action}] error:`, err);
      const message = err instanceof Error ? err.message : 'Network error';
      updateQueuedOpError(uidAtCall, queuedOpId, message);
      return { status: 'queued', queued: true, reason: message };
    }
  });

  cloudQueue = actionPromise.then(() => undefined, () => undefined);
  return actionPromise;
}

async function syncLeaderboardInternal(state: AppState): Promise<boolean> {
  if (!isSupabaseConfigured() || !globalUserId) return false;
  try {
    await cloudQueue;
    await flushPreferencesInternal();
    if (state.privacy?.showOnLeaderboard === false) {
      const { error } = await supabase.rpc('hide_my_leaderboard_entry');
      if (error) {
        // Leaderboard writes are server-owned. Never fall back to a direct table DELETE
        // when the privacy RPC is missing or unavailable.
        console.error('[syncLeaderboard] hide rpc error:', error);
        return false;
      }
      return true;
    }
    if (missingLeaderboardSyncRpc) {
      return false;
    }
    const { data, error } = await supabase.rpc('sync_my_leaderboard_entry', { p_today_key: todayStr() });
    if (error) {
      if (isMissingRpcError(error, 'sync_my_leaderboard_entry')) {
        if (!missingLeaderboardSyncRpc) {
          missingLeaderboardSyncRpc = true;
          console.warn('[STRYVEN] Leaderboard sync RPC (sync_my_leaderboard_entry) awaits database migration.');
        }
        return false;
      }
      console.error('[syncLeaderboard] rpc error:', error);
      return false;
    }
    return data !== false;
  } catch (err) {
    console.error('[syncLeaderboard] error:', err);
    return false;
  }
}

function doDailyReset() {
  const today = todayStr();
  const week = nowWeekKey();
  let needsServerReset = false;
  setState((s) => {
    const resetWeekly = s.weeklyMissionWeek !== week || !(s.weeklyMissionIds ?? []).length;
    const weeklyPatch = {
      weeklyMissionIds: resetWeekly ? WEEKLY_MISSIONS.map((m) => m.id) : s.weeklyMissionIds,
      weeklyMissionCompleted: resetWeekly ? {} : s.weeklyMissionCompleted ?? {},
      weeklyMissionWeek: week,
    };
    const prevResetDate = s.lastDailyResetDate;
    const isSameOrFutureReset =
      prevResetDate === today ||
      (prevResetDate !== null && /^\d{4}-\d{2}-\d{2}$/.test(prevResetDate) && prevResetDate > today);

    if (isSameOrFutureReset) {
      const existingChallenges = Array.from(
        new Set((s.dailyChallengeIds ?? []).map((id) => (id === 'dungeon_run' ? 'three_quests' : id))),
      );
      const nextChallenges = existingChallenges.length
        ? existingChallenges
        : [...DAILY_CHALLENGES].slice(0, 3).map((c) => c.id);
      if (resetWeekly) needsServerReset = true;
      return resetWeekly || existingChallenges.length !== (s.dailyChallengeIds ?? []).length
        ? { ...s, ...weeklyPatch, dailyChallengeIds: nextChallenges }
        : s;
    }

    needsServerReset = true;
    const streakCheck = reconcileDailyResetStreak(s, today);
    const shuffled = [...DAILY_CHALLENGES].sort(() => Math.random() - 0.5).slice(0, 3);
    const challengeIds = shuffled.map((c) => c.id);

    return {
      ...s,
      ...weeklyPatch,
      coreCompleted: Object.fromEntries(s.mainTasks.filter((t) => t.enabled).map((t) => [t.id, false])),
      customCompleted: {},
      dailyXp: 0,
      dailyPoints: 0,
      lastDailyResetDate: today,
      workoutsCompletedToday: 0,
      workoutRewardsClaimedToday: { push: false, pull: false, leg: false },
      workouts: {
        push: s.workouts.push.map((e) => ({ ...e, completed: false })),
        pull: s.workouts.pull.map((e) => ({ ...e, completed: false })),
        leg: s.workouts.leg.map((e) => ({ ...e, completed: false })),
      },
      schedule: s.schedule.map((sl) => ({ ...sl, completed: false })),
      dungeonClearedToday: false,
      dailyChallengeIds: challengeIds,
      dailyChallengeCompleted: {},
      dailyChallengeDate: today,
      streak: streakCheck.streak,
      bestStreak: streakCheck.bestStreak,
      lastActiveDate: streakCheck.lastActiveDate,
      streakShield: streakCheck.streakShield,
      studyDailyXpDate: today,
      dailyStudyXp: 0,
      secretDungeonAvailable: false,
      secretDungeonId: null,
      secretDungeonExpiresAt: null,
    };
  });
  if (needsServerReset && globalCloudLoaded) dispatchProgressionAction('daily_reset', {});
}

function addXp(s: AppState, amount: number, applyMultiplier = true): AppState {
  let xp = s.xp;
  let level = s.level;
  let multiplier = 1;
  if (applyMultiplier && s.doubleXpUntil && s.doubleXpUntil > Date.now()) multiplier = 2;
  const effective = Math.max(0, Math.floor(amount * multiplier));
  xp += effective;
  const newLevel = levelFromXp(xp);
  if (newLevel > level) {
    level = newLevel;
    setTimeout(() => playSound('levelup'), 50);
  }
  const promotion = evaluateRankUpTransition({
    prevXp: s.xp,
    nextXp: xp,
    userId: globalUserId,
    isHydrating: false,
    cloudRequired: isSupabaseConfigured(),
    cloudLoaded: globalCloudLoaded,
  });
  if (promotion.shouldCelebrate && !wasRankCelebrated(promotion.key)) {
    markRankCelebrated(promotion.key);
    setTimeout(() => {
      playSound('rankup');
      if (!s.accessibility?.reducedMotion) triggerConfetti(56);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('stryven:rank-up', {
            detail: { rank: promotion.currentRank, previousRank: promotion.previousRank, xp: promotion.xp },
          }),
        );
      }
    }, 350);
  }
  return { ...s, xp, level };
}

function addPoints(s: AppState, xp: number, points: number): AppState {
  const { awardedXp, newDailyXp } = calculateDailyXpAward(
    s.dailyXp,
    xp,
    Boolean(s.doubleXpUntil && s.doubleXpUntil > Date.now()),
    DAILY_XP_CAP,
  );
  if (awardedXp <= 0 && points <= 0) return s;
  let next = addXp(s, awardedXp, false);
  next = {
    ...next,
    totalPoints: next.totalPoints + points,
    dailyXp: newDailyXp,
    dailyPoints: next.dailyPoints + points,
  };
  const today = todayStr();
  const enabledMain = next.mainTasks.filter((t) => t.enabled);
  const allMain = enabledMain.every((t) => next.coreCompleted[t.id]);
  const disciplineScore = calculateDisciplineScore(next);
  const existing = next.history.find((h) => h.date === today);
  const dayRecord = {
    date: today,
    coreCompleted: next.coreCompleted,
    customCompleted: next.customCompleted,
    xpGained: next.dailyXp,
    pointsGained: next.dailyPoints,
    workoutCompleted: next.workoutsCompletedToday > 0,
    dungeonCleared: next.dungeonClearedToday,
    allMainDone: allMain,
    disciplineScore,
  };
  if (existing) next = { ...next, history: next.history.map((h) => (h.date === today ? dayRecord : h)) };
  else next = { ...next, history: [...next.history, dayRecord] };
  return next;
}

function markDailyTaskActivity(s: AppState): AppState {
  const today = todayStr();
  const updated = applyDailyStreakActivity(s, today);
  if (!updated.incremented && s.lastActiveDate === updated.lastActiveDate && s.streak === updated.streak) {
    return s;
  }
  return {
    ...s,
    streak: updated.streak,
    bestStreak: updated.bestStreak,
    lastActiveDate: updated.lastActiveDate,
    streakShield: updated.streakShield,
  };
}

function rollRarity(bonusLegendary = 0): Rarity {
  const r = Math.random() * 100;
  let acc = 0;
  const tiers: { rarity: Rarity; weight: number }[] = [
    { rarity: 'common', weight: 50 },
    { rarity: 'rare', weight: 30 },
    { rarity: 'epic', weight: 15 },
    { rarity: 'legendary', weight: 4.5 + bonusLegendary },
    { rarity: 'mythic', weight: 0.4 },
    { rarity: 'secret', weight: 0.1 },
  ];
  for (const t of tiers) {
    acc += t.weight;
    if (r < acc) return t.rarity;
  }
  return 'common';
}

function pickFromRarity<T extends { rarity: Rarity; id: string }>(items: T[], rarity: Rarity): T | null {
  const pool = items.filter((i) => i.rarity === rarity);
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function calculateDisciplineScore(state: AppState): number {
  return calculateDisciplineScoreFromTasks(state.mainTasks, state.coreCompleted, state.customTasks, state.customCompleted);
}

function milestoneProgress(state: AppState, milestone: Milestone): number {
  switch (milestone.type) {
    case 'tasks':
      return countTotalCompletedQuests(state);
    case 'streak':
      return state.bestStreak;
    case 'dungeons':
      return state.dungeonsCleared;
    case 'xp':
      return state.xp;
    case 'workouts':
      return state.workoutSessions.length;
    default:
      return 0;
  }
}

async function updateProfile(
  patch: Partial<Pick<AppState, 'username' | 'avatar' | 'avatarColor' | 'bannerColor' | 'nameColor' | 'theme'>>,
): Promise<boolean> {
  const sanitized: Partial<Pick<AppState, 'username' | 'avatar' | 'avatarColor' | 'bannerColor' | 'nameColor' | 'theme'>> = {
    ...patch,
  };
  const previousUsername = globalState.username;

  if ('username' in sanitized && sanitized.username !== undefined) {
    const cleanName = sanitized.username.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (cleanName.length < 3) {
      toast({ title: 'Invalid codename', message: 'Codename must be at least 3 characters.', type: 'error' });
      return false;
    }
    sanitized.username = cleanName;
  }
  if ('avatar' in sanitized && sanitized.avatar !== undefined) sanitized.avatar = sanitizeAvatarValue(sanitized.avatar);
  if ('avatarColor' in sanitized && sanitized.avatarColor !== undefined) {
    sanitized.avatarColor = sanitizeCssHexColor(sanitized.avatarColor, '#3975E8');
  }
  if ('bannerColor' in sanitized && sanitized.bannerColor !== undefined) {
    sanitized.bannerColor = sanitizeCssHexColor(sanitized.bannerColor, '#0D1222');
  }
  if ('nameColor' in sanitized && sanitized.nameColor !== undefined) {
    sanitized.nameColor = sanitized.nameColor ? sanitizeCssHexColor(sanitized.nameColor, '') : '';
  }

  setState((s) => ({ ...s, ...sanitized }));
  const { username: nextUsername, ...cosmeticPatch } = sanitized;
  if (Object.keys(cosmeticPatch).length > 0) queuePreferencePatch(cosmeticPatch);

  let usernamePromise: Promise<boolean> | null = null;
  if (isSupabaseConfigured() && globalUserId) {
    const uidAtCall = globalUserId;
    if (nextUsername !== undefined) {
      usernamePromise = cloudQueue.then(async (): Promise<boolean> => {
        if (uidAtCall !== globalUserId) return false;
        const ok = await savePreferencesRpcInternal({ username: nextUsername });
        if (!ok) {
          consumePrefQueueKeys(uidAtCall, ['username']);
          if (uidAtCall === globalUserId && globalState.username === nextUsername) {
            setState((s) => ({ ...s, username: previousUsername }));
            writeScopedFallbackState(uidAtCall, globalState);
          }
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            toast({
              title: 'Codename not updated',
              message: 'Codename uniqueness must be verified online before saving.',
              type: 'error',
            });
          }
          return false;
        }
        return true;
      });
      cloudQueue = usernamePromise.then(() => undefined, () => undefined);
    }

    const profilePatch: Record<string, string> = {};
    if ('avatar' in sanitized) profilePatch.avatar = sanitized.avatar!;
    if ('avatarColor' in sanitized) profilePatch.avatar_color = sanitized.avatarColor!;
    if ('bannerColor' in sanitized) profilePatch.banner_color = sanitized.bannerColor!;
    if ('nameColor' in sanitized) profilePatch.name_color = sanitized.nameColor!;
    if ('theme' in sanitized) profilePatch.theme = sanitized.theme!;

    if (Object.keys(profilePatch).length > 0) {
      void supabase
        .from('profiles')
        .upsert({ id: globalUserId, ...profilePatch })
        .then(({ error }) => {
          if (error) console.error('[updateProfile] sync error:', error);
        });
    }
  }

  return usernamePromise ? usernamePromise : true;
}

function toggleCoreTask(id: string) {
  let dispatched = false;
  let awardedXp = 0;
  let clearedDailyBoard = false;
  let completedLabel = 'Quest';
  setState((s) => {
    const task = s.mainTasks.find((t) => t.id === id);
    if (!task || !task.enabled || s.coreCompleted[id]) return s;
    dispatched = true;
    completedLabel = task.label;
    const next = { ...s, coreCompleted: { ...s.coreCompleted, [id]: true } };
    const basePoints = resolveCanonicalMainTaskPoints(task.id, task.points);
    const taskXp = capTaskXp(Math.round(basePoints * shadowXpMultiplier(s)));
    awardedXp = taskXp;
    const coinReward = Math.max(10, Math.floor(basePoints * 0.3));
    const enabledTasks = s.mainTasks.filter((item) => item.enabled);
    clearedDailyBoard = enabledTasks.length > 0 && enabledTasks.every((item) =>
      item.id === id || Boolean(next.coreCompleted[item.id]),
    );
    let withPoints = addPoints(next, taskXp, taskXp);
    withPoints = markDailyTaskActivity(withPoints);
    playSound('task');
    return { ...withPoints, coins: withPoints.coins + coinReward };
  });
  if (dispatched) {
    void dispatchProgressionAction('complete_core_task', { taskId: id }).then((outcome) => {
      const feedback = getCoreTaskDispatchFeedback(outcome, {
        label: completedLabel,
        awardedXp,
        clearedDailyBoard,
      });
      if (!feedback) return;
      if (feedback.showConfetti) triggerConfetti(feedback.confettiCount);
      toast({
        title: feedback.title,
        message: feedback.message,
        type: feedback.type,
        icon: feedback.icon,
      });
      if (outcome.status === 'confirmed' || outcome.status === 'local') {
        const deliveryStatus = outcome.status === 'confirmed' ? 'confirmed' : 'local';
        emitShadowAchievement({
          userId: globalUserId,
          eventType: 'quest_completed',
          sourceModule: 'quests',
          recordId: id,
          title: completedLabel,
          deliveryStatus,
          metadata: { xp: awardedXp },
        });
        if (clearedDailyBoard) {
          emitShadowAchievement({
            userId: globalUserId,
            eventType: 'daily_board_cleared',
            sourceModule: 'quests',
            recordId: todayStr(),
            title: 'Daily Board Cleared',
            deliveryStatus,
            metadata: { xp: awardedXp },
          });
        }
        if (STREAK_MILESTONES.has(globalState.streak)) {
          emitShadowAchievement({
            userId: globalUserId,
            eventType: 'streak_milestone',
            sourceModule: 'dashboard',
            recordId: String(globalState.streak),
            title: `${globalState.streak}-Day Streak`,
            deliveryStatus,
            idempotencyKey: `${globalUserId}:streak_milestone:${globalState.streak}`,
            metadata: { streak: globalState.streak },
          });
        }
      }
    });
  }
}

function toggleCustomTask(id: string) {
  let dispatched = false;
  let customLabel = 'Custom Quest';
  let awardedXp = 0;
  setState((s) => {
    const task = s.customTasks.find((t) => t.id === id);
    if (!task || s.customCompleted[id]) return s;
    dispatched = true;
    customLabel = task.label;
    const next = { ...s, customCompleted: { ...s.customCompleted, [id]: true } };
    const basePoints = capCustomTaskXp(task.points);
    const taskXp = capTaskXp(Math.floor(basePoints * shadowXpMultiplier(s)));
    awardedXp = taskXp;
    const coinReward = Math.max(5, Math.floor(basePoints * 0.2));
    let withPoints = addPoints(next, taskXp, taskXp);
    withPoints = markDailyTaskActivity(withPoints);
    playSound('task');
    return { ...withPoints, coins: withPoints.coins + coinReward };
  });
  if (dispatched) {
    void dispatchProgressionAction('complete_custom_task', { taskId: id }).then((outcome) => {
      if (outcome.status === 'confirmed' || outcome.status === 'local') {
        emitShadowAchievement({
          userId: globalUserId,
          eventType: 'custom_quest_completed',
          sourceModule: 'quests',
          recordId: id,
          title: customLabel,
          deliveryStatus: outcome.status === 'confirmed' ? 'confirmed' : 'local',
          metadata: { xp: awardedXp },
        });
      }
    });
  }
}

function addCustomTask(label: string, emoji: string, points: number): boolean {
  const clean = label.trim();
  if (!clean) return false;
  let added = false;
  setState((s) => {
    if (s.customTasks.length >= MAX_CUSTOM_TASKS) return s;
    const newId = uid();
    if (isCanonicalCoreTask(newId)) return s;
    added = true;
    return {
      ...s,
      customTasks: [
        ...s.customTasks,
        { id: newId, label: clean, emoji, points: capCustomTaskXp(points), createdAt: Date.now() },
      ],
    };
  });
  if (added) queuePreferencePatch({ customTasks: globalState.customTasks });
  return added;
}

function updateCustomTask(id: string, patch: { label?: string; emoji?: string; points?: number }) {
  setState((s) => ({
    ...s,
    customTasks: s.customTasks.map((t) =>
      t.id === id
        ? {
            ...t,
            ...patch,
            points: patch.points === undefined ? capCustomTaskXp(t.points) : capCustomTaskXp(patch.points),
          }
        : t,
    ),
  }));
  queuePreferencePatch({ customTasks: globalState.customTasks });
}

function deleteCustomTask(id: string) {
  setState((s) => ({
    ...s,
    customTasks: s.customTasks.filter((t) => t.id !== id),
    customCompleted: Object.fromEntries(Object.entries(s.customCompleted).filter(([k]) => k !== id)),
  }));
  queuePreferencePatch({ customTasks: globalState.customTasks });
}

function addMainTask(data: {
  label: string;
  emoji: string;
  points: number;
  description?: string;
  category?: 'body' | 'mind' | 'spirit' | 'work';
}): boolean {
  const clean = data.label.trim();
  if (!clean) return false;
  let added = false;
  setState((s) => {
    added = true;
    const newTask: MainTask = {
      id: uid(),
      label: clean,
      emoji: data.emoji,
      points: capCustomTaskXp(data.points),
      description: data.description ?? '',
      category: data.category ?? 'body',
      enabled: true,
      order: s.mainTasks.length,
    };
    return {
      ...s,
      mainTasks: [...s.mainTasks, newTask],
      coreCompleted: { ...s.coreCompleted, [newTask.id]: false },
    };
  });
  if (added) queuePreferencePatch({ mainTasks: globalState.mainTasks });
  return added;
}

function updateMainTask(
  id: string,
  patch: {
    label?: string;
    emoji?: string;
    points?: number;
    description?: string;
    category?: 'body' | 'mind' | 'spirit' | 'work';
    enabled?: boolean;
  },
) {
  setState((s) => ({
    ...s,
    mainTasks: s.mainTasks.map((t) =>
      t.id === id
        ? {
            ...t,
            ...patch,
            points: resolveCanonicalMainTaskPoints(t.id, patch.points === undefined ? t.points : patch.points),
          }
        : t,
    ),
  }));
  queuePreferencePatch({ mainTasks: globalState.mainTasks });
}

function deleteMainTask(id: string) {
  setState((s) => {
    const remaining = s.mainTasks.filter((t) => t.id !== id).map((t, i) => ({ ...t, order: i }));
    const newCoreCompleted = { ...s.coreCompleted };
    delete newCoreCompleted[id];
    return { ...s, mainTasks: remaining, coreCompleted: newCoreCompleted };
  });
  queuePreferencePatch({ mainTasks: globalState.mainTasks });
}

function reorderMainTask(id: string, direction: 'up' | 'down') {
  setState((s) => {
    const tasks = [...s.mainTasks].sort((a, b) => a.order - b.order);
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return s;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= tasks.length) return s;
    [tasks[idx], tasks[swapIdx]] = [tasks[swapIdx], tasks[idx]];
    return { ...s, mainTasks: tasks.map((t, i) => ({ ...t, order: i })) };
  });
  queuePreferencePatch({ mainTasks: globalState.mainTasks });
}

function toggleExercise(dayId: 'push' | 'pull' | 'leg', exerciseId: string) {
  if (isSupabaseConfigured()) return;
  setState((s) => {
    const exercises = s.workouts[dayId].map((e) => (e.id === exerciseId ? { ...e, completed: !e.completed } : e));
    const allDone = exercises.every((e) => e.completed);
    let workoutsCompleted = s.workoutsCompletedToday;
    let lastWorkout = s.lastWorkoutDate;
    const alreadyRewarded = s.workoutRewardsClaimedToday?.[dayId] ?? false;
    if (allDone && !s.workouts[dayId].every((e) => e.completed) && !alreadyRewarded) {
      workoutsCompleted += 1;
      lastWorkout = todayStr();
      playSound('task');
      let withXp = addPoints(s, 150, 150);
      withXp = markDailyTaskActivity(withXp);
      return {
        ...withXp,
        workouts: { ...s.workouts, [dayId]: exercises },
        workoutsCompletedToday: workoutsCompleted,
        workoutRewardsClaimedToday: { ...s.workoutRewardsClaimedToday, [dayId]: true },
        lastWorkoutDate: lastWorkout,
      };
    }
    return { ...s, workouts: { ...s.workouts, [dayId]: exercises } };
  });
}

function addExercise(
  dayId: 'push' | 'pull' | 'leg',
  name: string,
  sets: number,
  reps: string,
  section: 'stretching' | 'main' | 'plyometric',
) {
  setState((s) => ({
    ...s,
    workouts: {
      ...s.workouts,
      [dayId]: [...s.workouts[dayId], { id: uid(), name, sets, reps, section, completed: false }],
    },
  }));
}

function updateExercise(
  dayId: 'push' | 'pull' | 'leg',
  exerciseId: string,
  patch: { name?: string; sets?: number; reps?: string },
) {
  setState((s) => ({
    ...s,
    workouts: {
      ...s.workouts,
      [dayId]: s.workouts[dayId].map((e) => (e.id === exerciseId ? { ...e, ...patch } : e)),
    },
  }));
}

function deleteExercise(dayId: 'push' | 'pull' | 'leg', exerciseId: string) {
  setState((s) => ({
    ...s,
    workouts: {
      ...s.workouts,
      [dayId]: s.workouts[dayId].filter((e) => e.id !== exerciseId),
    },
  }));
}

function addScheduleSlot(slot: { start: string; end: string; label: string; color: string }) {
  setState((s) => ({ ...s, schedule: [...s.schedule, { id: uid(), ...slot, completed: false }] }));
}

function updateScheduleSlot(id: string, patch: { start?: string; end?: string; label?: string; color?: string }) {
  setState((s) => ({
    ...s,
    schedule: s.schedule.map((sl) => (sl.id === id ? { ...sl, ...patch } : sl)),
  }));
}

function toggleScheduleSlot(id: string) {
  if (isSupabaseConfigured()) return;
  setState((s) => {
    const slot = s.schedule.find((sl) => sl.id === id);
    if (!slot || slot.completed) return s;
    playSound('task');
    let next = { ...s, schedule: s.schedule.map((sl) => (sl.id === id ? { ...sl, completed: true } : sl)) };
    next = addPoints(next, 20, 20);
    return markDailyTaskActivity(next);
  });
}

function deleteScheduleSlot(id: string) {
  setState((s) => ({ ...s, schedule: s.schedule.filter((sl) => sl.id !== id) }));
}

function clearDungeon(dungeonId: string): DropResult[] {
  if (isSupabaseConfigured()) return [];
  const drops: DropResult[] = [];
  setState((s) => {
    const dungeon = DUNGEONS.find((d) => d.id === dungeonId);
    if (!dungeon || s.dungeonClearedToday) return s;
    if (getRankIndex(getRankByXp(s.xp).id) < getRankIndex(dungeon.rankId)) return s;
    const next = addPoints(s, dungeon.rewardXp, dungeon.rewardXp);
    return {
      ...next,
      dungeonClearedToday: true,
      lastDungeonDate: todayStr(),
      dungeonsCleared: next.dungeonsCleared + 1,
    };
  });
  playSound('rankup');
  return drops;
}

function damageBoss(amount: number): DropResult[] {
  if (isSupabaseConfigured()) return [];
  let drops: DropResult[] = [];
  setState((s) => {
    const bossId = 'dungeon_boss';
    if (s.bossDefeated[bossId]) return s;
    const currentHp = s.bossHpRemaining[bossId] ?? BOSS_DUNGEON.totalHp;
    const safeAmount = Math.max(0, Math.min(100, Math.floor(Number.isFinite(amount) ? amount : 0)));
    if (safeAmount <= 0) return s;
    const actualDamage = Math.min(safeAmount, currentHp);
    const newHp = Math.max(0, currentHp - actualDamage);
    let next = addPoints(s, actualDamage, actualDamage);
    next = { ...next, bossHpRemaining: { ...next.bossHpRemaining, [bossId]: newHp } };
    if (newHp === 0) {
      next = {
        ...next,
        bossDefeated: { ...next.bossDefeated, [bossId]: true },
        coins: next.coins + BOSS_DUNGEON.rewardCoins,
      };
      drops = [
        { type: 'aura', itemId: BOSS_DUNGEON.auraId, rarity: 'legendary', label: 'Shadow Monarch Aura' },
        { type: 'title', itemId: BOSS_DUNGEON.titleId, rarity: 'legendary', label: 'Shadow Monarch Title' },
        { type: 'badge', itemId: BOSS_DUNGEON.badgeId, rarity: 'legendary', label: 'Boss Slayer Badge' },
      ];
      const existing = new Set(next.inventory.map((i) => `${i.type}:${i.id}`));
      const newItems = drops
        .filter((d) => d.itemId && !existing.has(`${d.type}:${d.itemId}`))
        .map((d) => ({
          id: d.itemId!,
          type: d.type as InventoryItem['type'],
          obtainedAt: Date.now(),
          favorite: false,
        }));
      return { ...next, inventory: [...next.inventory, ...newItems] };
    }
    return next;
  });
  playSound('task');
  return drops;
}

function clearSecretDungeon(dungeonId: string): DropResult[] {
  if (isSupabaseConfigured()) return [];
  const drops: DropResult[] = [];
  setState((s) => {
    const dungeon = SECRET_DUNGEONS.find((d) => d.id === dungeonId);
    if (!dungeon || !s.secretDungeonAvailable || s.secretDungeonId !== dungeonId) return s;
    if (s.secretDungeonExpiresAt !== null && s.secretDungeonExpiresAt < Date.now()) return s;
    const next = addPoints(s, dungeon.rewardXp, dungeon.rewardXp);
    return {
      ...next,
      secretDungeonAvailable: false,
      secretDungeonId: null,
      secretDungeonExpiresAt: null,
      dungeonsCleared: next.dungeonsCleared + 1,
    };
  });
  playSound('rankup');
  return drops;
}

type DailyLoginReward = (typeof DAILY_LOGIN_REWARDS)[number];

function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function claimLoginReward(): { reward: DailyLoginReward; newIndex: number } | null {
  if (isSupabaseConfigured()) return null;
  let result: { reward: DailyLoginReward; newIndex: number } | null = null;
  setState((s) => {
    const today = todayStr();
    if (s.lastLoginClaimDate === today) return s;
    const yesterday = getYesterdayStr();
    const newStreak = s.lastLoginClaimDate === yesterday ? s.loginStreak + 1 : 1;
    const index = (newStreak - 1) % 30;
    const reward = DAILY_LOGIN_REWARDS[index];
    result = { reward, newIndex: index };
    let next: AppState = { ...s, lastLoginClaimDate: today, loginStreak: newStreak };
    if (reward.type === 'coins') next = { ...next, coins: next.coins + reward.amount };
    else if (reward.type === 'xp') next = addPoints(next, reward.amount, 0);
    else if (reward.type === 'chest') {
      next = {
        ...next,
        chestInventory: {
          ...next.chestInventory,
          common_chest: (next.chestInventory.common_chest ?? 0) + reward.amount,
        },
      };
    } else if (reward.type === 'aura') {
      const pool = AURAS.filter((a) => a.rarity === reward.aura);
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick && !next.inventory.some((i) => i.id === pick.id && i.type === 'aura')) {
        next = {
          ...next,
          inventory: [...next.inventory, { id: pick.id, type: 'aura', obtainedAt: Date.now(), favorite: false }],
        };
      } else if (pick) {
        next = { ...next, coins: next.coins + 150 };
      }
    }
    if (reward.shield) next = { ...next, streakShield: next.streakShield + 1 };
    return next;
  });
  if (result) playSound('reward');
  return result;
}

function spinWheel(): DropResult | null {
  if (isSupabaseConfigured()) return null;
  let result: DropResult | null = null;
  setState((s) => {
    const today = todayStr();
    if (s.lastSpinDate === today) return s;
    const totalWeight = SPIN_REWARDS.reduce((a, r) => a + r.weight, 0);
    let roll = Math.random() * totalWeight;
    let chosen = SPIN_REWARDS[0];
    for (const r of SPIN_REWARDS) {
      roll -= r.weight;
      if (roll <= 0) {
        chosen = r;
        break;
      }
    }
    let next: AppState = { ...s, lastSpinDate: today, lastSpinRewardId: chosen.id };
    if (chosen.type === 'coins') {
      next = { ...next, coins: next.coins + chosen.amount };
      result = { type: 'coins', amount: chosen.amount, label: `${chosen.amount} Coins` };
    } else if (chosen.type === 'xp') {
      next = addPoints(next, chosen.amount, 0);
      result = { type: 'xp', amount: chosen.amount, label: `${chosen.amount} XP` };
    } else if (chosen.type === 'shards') {
      const coins = chosen.amount * 10;
      next = { ...next, coins: next.coins + coins };
      result = { type: 'coins', amount: coins, label: `${coins} Coins (Aura Shards converted)` };
    } else if (chosen.type === 'double_xp') {
      next = { ...next, doubleXpUntil: Date.now() + 3600 * 1000 };
      result = { type: 'xp', amount: 0, label: 'Double XP for 1 hour' };
    } else if (chosen.type === 'chest') {
      next = {
        ...next,
        chestInventory: { ...next.chestInventory, common_chest: (next.chestInventory.common_chest ?? 0) + 1 },
      };
      result = { type: 'chest', amount: 1, label: 'Mystery Chest' };
    } else if (chosen.type === 'weapon' || chosen.type === 'aura') {
      const rarity = rollRarity();
      const item = chosen.type === 'weapon' ? pickFromRarity(WEAPONS, rarity) : pickFromRarity(AURAS, rarity);
      if (item && !next.inventory.some((i) => i.id === item.id && i.type === chosen.type)) {
        next = {
          ...next,
          inventory: [...next.inventory, { id: item.id, type: chosen.type, obtainedAt: Date.now(), favorite: false }],
        };
        result = { type: chosen.type, itemId: item.id, rarity, label: item.name };
      } else {
        const coins = chosen.type === 'weapon' ? 100 : 150;
        next = { ...next, coins: next.coins + coins };
        result = { type: 'coins', amount: coins, label: `${coins} Coins (duplicate conversion)` };
      }
    }
    return next;
  });
  playSound('reward');
  return result;
}

function claimChallenge(challengeId: string): boolean {
  let claimed = false;
  setState((s) => {
    const challenge = DAILY_CHALLENGES.find((c) => c.id === challengeId);
    if (!challenge || s.dailyChallengeCompleted[challengeId] || !challenge.check(s)) return s;
    claimed = true;
    const challengeXp = capTaskXp(challenge.xp);
    let next = addPoints(s, challengeXp, 0);
    next = {
      ...next,
      coins: next.coins + challenge.coins,
      dailyChallengeCompleted: { ...next.dailyChallengeCompleted, [challengeId]: true },
    };
    return next;
  });
  if (claimed) {
    playSound('task');
    dispatchProgressionAction('claim_daily_challenge', { challengeId });
  }
  return claimed;
}

function claimWeeklyMission(missionId: string): boolean {
  let claimed = false;
  setState((s) => {
    const week = nowWeekKey();
    const mission = WEEKLY_MISSIONS.find((item) => item.id === missionId);
    if (
      !mission ||
      s.weeklyMissionWeek !== week ||
      !(s.weeklyMissionIds ?? []).includes(missionId) ||
      s.weeklyMissionCompleted?.[missionId] ||
      mission.progress(s) < mission.target
    ) {
      return s;
    }
    claimed = true;
    const next = addPoints(s, mission.xp, 0);
    return {
      ...next,
      coins: next.coins + mission.coins,
      weeklyMissionCompleted: { ...(next.weeklyMissionCompleted ?? {}), [missionId]: true },
    };
  });
  if (claimed) {
    playSound('reward');
    dispatchProgressionAction('claim_weekly_mission', { missionId });
  }
  return claimed;
}

function equipItem(type: 'aura' | 'weapon' | 'title' | 'shield' | 'frame' | 'background', itemId: string) {
  let changed = false;
  setState((s) => {
    if (!s.inventory.some((item) => item.id === itemId && item.type === type)) return s;
    changed = true;
    return { ...s, equipped: { ...s.equipped, [type]: itemId } };
  });
  if (changed) queuePreferencePatch({ equipped: globalState.equipped });
}

function unequipItem(type: 'aura' | 'weapon' | 'title' | 'shield' | 'frame' | 'background') {
  setState((s) => ({ ...s, equipped: { ...s.equipped, [type]: null } }));
  queuePreferencePatch({ equipped: globalState.equipped });
}

function toggleFavorite(itemId: string) {
  setState((s) => ({
    ...s,
    inventory: s.inventory.map((i) => (i.id === itemId ? { ...i, favorite: !i.favorite } : i)),
  }));
}

function addItem(item: { id: string; type: InventoryItem['type'] }) {
  if (isSupabaseConfigured()) return;
  setState((s) =>
    s.inventory.some((i) => i.id === item.id && i.type === item.type)
      ? s
      : [...s.inventory].length >= 0
        ? { ...s, inventory: [...s.inventory, { id: item.id, type: item.type, obtainedAt: Date.now(), favorite: false }] }
        : s,
  );
}

function setCustomBackground(dataUrl: string | null) {
  const safeUrl = dataUrl ? sanitizeMediaOrStoragePath(dataUrl, 'image') : null;
  setState((s) => ({
    ...s,
    customBackground: safeUrl,
    backgroundType: safeUrl ? 'image' : s.backgroundVideo ? 'video' : s.selectedBackgroundId ? 'animated' : 'default',
  }));
  queuePreferencePatch({ customBackground: globalState.customBackground, backgroundType: globalState.backgroundType });
}

function setBackgroundVideo(dataUrl: string | null) {
  const safeUrl = dataUrl ? sanitizeMediaOrStoragePath(dataUrl, 'video') : null;
  setState((s) => ({
    ...s,
    backgroundVideo: safeUrl,
    backgroundType: safeUrl ? 'video' : s.customBackground ? 'image' : s.selectedBackgroundId ? 'animated' : 'default',
  }));
  queuePreferencePatch({ backgroundVideo: globalState.backgroundVideo, backgroundType: globalState.backgroundType });
}

function setBackgroundType(type: 'default' | 'image' | 'video' | 'animated') {
  setState((s) => ({ ...s, backgroundType: type }));
  queuePreferencePatch({ backgroundType: type });
}

function setBackgroundBlur(n: number) {
  setState((s) => ({ ...s, backgroundBlur: n }));
  queuePreferencePatch({ backgroundBlur: n });
}

function setBackgroundDarken(n: number) {
  setState((s) => ({ ...s, backgroundDarken: n }));
  queuePreferencePatch({ backgroundDarken: n });
}

function setBackgroundBrightness(n: number) {
  setState((s) => ({ ...s, backgroundBrightness: n }));
  queuePreferencePatch({ backgroundBrightness: n });
}

function setSelectedBackground(id: string | null) {
  setState((s) => ({ ...s, selectedBackgroundId: id }));
  queuePreferencePatch({ selectedBackgroundId: id });
}

function toggleSound() {
  setState((s) => ({ ...s, soundEnabled: !s.soundEnabled }));
  queuePreferencePatch({ soundEnabled: globalState.soundEnabled });
}

function updateNotifications(patch: Partial<AppState['notifications']>) {
  setState((s) => ({ ...s, notifications: { ...s.notifications, ...patch } }));
  queuePreferencePatch({ notifications: globalState.notifications });
}

function sendChat(text: string) {
  const userMsg = { id: uid(), role: 'user' as const, text, at: Date.now() };
  setState((s) => ({ ...s, chat: [...s.chat, userMsg] }));
  queuePreferencePatch({ chat: globalState.chat });
}

function addAIMessage(text: string) {
  const aiMsg = { id: uid(), role: 'ai' as const, text, at: Date.now() };
  setState((s) => ({ ...s, chat: [...s.chat, aiMsg] }));
  queuePreferencePatch({ chat: globalState.chat });
}

function addFriend(name: string) {
  setState((s) => ({
    ...s,
    friends: [
      ...s.friends,
      { id: uid(), name, level: 1, rankId: 'E' as const, streak: 0, xp: 0, auraColor: '#3975E8' },
    ],
  }));
  queuePreferencePatch({ friends: globalState.friends });
}

function removeFriend(id: string) {
  setState((s) => ({ ...s, friends: s.friends.filter((f) => f.id !== id) }));
  queuePreferencePatch({ friends: globalState.friends });
}

function sendMotivation(_id: string) {
  playSound('task');
}

function setNote(date: string, text: string) {
  setState((s) => ({ ...s, notes: { ...s.notes, [date]: text } }));
  queuePreferencePatch({ notes: globalState.notes });
}

function resetAll() {
  const prev = globalState;
  const fresh = createDefaultState();
  globalState = {
    ...fresh,
    username: prev.username,
    avatar: prev.avatar,
    avatarColor: prev.avatarColor,
    bannerColor: prev.bannerColor,
    nameColor: prev.nameColor,
    theme: prev.theme,
    soundEnabled: prev.soundEnabled,
    customBackground: prev.customBackground,
    backgroundVideo: prev.backgroundVideo,
    backgroundType: prev.backgroundType,
    backgroundBlur: prev.backgroundBlur,
    backgroundDarken: prev.backgroundDarken,
    backgroundBrightness: prev.backgroundBrightness,
    selectedBackgroundId: prev.selectedBackgroundId,
    notifications: prev.notifications,
    accessibility: prev.accessibility,
    privacy: prev.privacy,
    studyGoals: normalizeStudyGoals(prev.studyGoals),
  };
  if (!isSupabaseConfigured()) writeOfflineState(globalState);
  try {
    localStorage.removeItem('stryven-workout-history-v1');
    localStorage.removeItem('stryven-story-workout-events-v1');
    localStorage.removeItem('stryven-active-workout-session-v1');
    localStorage.removeItem(STUDY_ACTIVE_TIMER_STORAGE_KEY);
    window.dispatchEvent(new Event('stryven-workout-history-updated'));
  } catch {
    /* Ignore storage errors in restricted browsing contexts */
  }
  notify();
  if (globalCloudLoaded && isSupabaseConfigured()) {
    dispatchProgressionAction('reset_my_progression', {});
    void syncLeaderboardInternal(globalState);
  }
}

function completeStoryMission(missionId: string, reward: { xp: number; coins?: number }) {
  let completed = false;
  setState((s) => {
    if (s.storyCompletedMissions[missionId]) return s;
    const mission = ALL_CHAPTERS.flatMap((chapter) => chapter.missions).find((m) => m.id === missionId);
    const boss = mission ? undefined : ALL_CHAPTERS.map((chapter) => chapter.boss).find((b) => `boss_${b.id}` === missionId);
    if (!mission && !boss) return s;
    const expectedXp = mission?.xpReward ?? boss?.xpReward ?? 0;
    if (reward.xp !== expectedXp) return s;
    completed = true;
    let next = addPoints(s, capTaskXp(expectedXp), 0);
    if (reward.coins) next = { ...next, coins: next.coins + reward.coins };
    return { ...next, storyCompletedMissions: { ...next.storyCompletedMissions, [missionId]: true } };
  });
  if (completed) {
    playSound('reward');
    dispatchProgressionAction('complete_story_mission', { missionId });
  }
}

function setStoryChoice(chapterId: string, choiceId: string) {
  setState((s) => ({ ...s, storyChoices: { ...s.storyChoices, [chapterId]: choiceId } }));
  queuePreferencePatch({ storyChoices: globalState.storyChoices });
}

function defeatStoryBoss(bossId: string) {
  if (isSupabaseConfigured()) return;
  setState((s) => (s.storyBossDefeated[bossId] ? s : { ...s, storyBossDefeated: { ...s.storyBossDefeated, [bossId]: true } }));
  playSound('rankup');
}

function extractShadow(bossId: string): boolean {
  if (isSupabaseConfigured()) return false;
  let extracted = false;
  setState((s) => {
    if (
      !VALID_STORY_BOSS_IDS.has(bossId) ||
      !s.storyBossDefeated[bossId] ||
      (s.level < 10 && s.streak < 30) ||
      (s.shadowExtractedBossIds ?? []).includes(bossId)
    ) {
      return s;
    }
    extracted = true;
    return { ...s, shadowExtractedBossIds: [...(s.shadowExtractedBossIds ?? []), bossId] };
  });
  if (extracted) playSound('rankup');
  return extracted;
}

function advanceStoryChapter() {
  setState((s) => {
    if (s.storyChapter >= ALL_STORY_CHAPTER_COUNT) return s;
    return { ...s, storyChapter: Math.min(s.storyChapter + 1, ALL_STORY_CHAPTER_COUNT), storyMission: 0 };
  });
  playSound('rankup');
}

function setStoryMission(missionIndex: number) {
  setState((s) => ({ ...s, storyMission: missionIndex }));
}

function interactNPC(npcId: string, repChange: number) {
  setState((s) => ({
    ...s,
    storyNpcReputation: { ...s.storyNpcReputation, [npcId]: (s.storyNpcReputation[npcId] ?? 0) + repChange },
  }));
}

function unlockLore(loreId: string) {
  setState((s) => (s.storyLoreUnlocked.includes(loreId) ? s : { ...s, storyLoreUnlocked: [...s.storyLoreUnlocked, loreId] }));
}

function unlockStoryAchievement(achievementId: string) {
  setState((s) =>
    s.storyAchievements.includes(achievementId) ? s : { ...s, storyAchievements: [...s.storyAchievements, achievementId] },
  );
  playSound('rankup');
}

function unlockAchievements(ids: string[]) {
  if (isSupabaseConfigured() || ids.length === 0) return;
  setState((s) => {
    const existing = new Set(s.achievements.map((a) => a.id));
    const toAdd = ids.filter((id) => !existing.has(id));
    if (toAdd.length === 0) return s;
    return { ...s, achievements: [...s.achievements, ...toAdd.map((id) => ({ id, unlockedAt: Date.now() }))] };
  });
}

function removeAchievements(ids: string[]) {
  if (isSupabaseConfigured() || ids.length === 0) return;
  setState((s) => {
    const toRemove = new Set(ids);
    const filtered = s.achievements.filter((a) => !toRemove.has(a.id));
    if (filtered.length === s.achievements.length) return s;
    return { ...s, achievements: filtered };
  });
}

function clearChat() {
  setState((s) => ({ ...s, chat: [] }));
  queuePreferencePatch({ chat: [] });
}

function foundEasterEgg(id: string) {
  setState((s) => (s.easterEggsFound.includes(id) ? s : { ...s, easterEggsFound: [...s.easterEggsFound, id] }));
}

function engageBoss(bossId: string) {
  setState((s) => ({ ...s, activeBossId: bossId }));
  playSound('whoosh');
}

function safeAmountForDamage(n: number) {
  return n;
}

function attackBoss(bossId: string, damage: number): DropResult[] {
  if (isSupabaseConfigured()) return [];
  let drops: DropResult[] = [];
  setState((s) => {
    if (s.bossDefeated[bossId]) return s;
    const currentHp = s.bossHpRemaining[bossId] ?? 0;
    const safeDamage = Math.max(0, Math.min(100, Math.floor(Number.isFinite(damage) ? damage : 0)));
    if (safeDamage <= 0 || currentHp <= 0) return s;
    const actualDamage = Math.min(safeAmountForDamage(safeDamage), currentHp);
    const newHp = Math.max(0, currentHp - actualDamage);
    let next = addPoints(s, actualDamage, actualDamage);
    next = { ...next, bossHpRemaining: { ...next.bossHpRemaining, [bossId]: newHp } };
    if (newHp === 0) {
      next = {
        ...next,
        bossDefeated: { ...next.bossDefeated, [bossId]: true },
        activeBossId: null,
        coins: next.coins + 500,
      };
      drops = [{ type: 'coins', amount: 500, label: '500 Coins' }];
      playSound('rankup');
    } else {
      playSound('task');
    }
    return next;
  });
  return drops;
}

function openChest(chestId: string): DropResult | null {
  if (isSupabaseConfigured()) return null;
  let result: DropResult | null = null;
  setState((s) => {
    const count = s.chestInventory[chestId] ?? 0;
    const chest = getChestById(chestId);
    if (count <= 0 || !chest) return s;
    const dropType = ['coins', 'xp', 'weapon', 'aura', 'title'] as const;
    const pick = dropType[Math.floor(Math.random() * dropType.length)];
    if (pick === 'coins') {
      const amt = 50 + Math.floor(Math.random() * 200);
      result = { type: 'coins', amount: amt, label: `${amt} Coins` };
      return { ...s, chestInventory: { ...s.chestInventory, [chestId]: count - 1 }, coins: s.coins + amt };
    }
    if (pick === 'xp') {
      const amt = 50 + Math.floor(Math.random() * 150);
      result = { type: 'xp', amount: amt, label: `${amt} XP` };
      const next = addPoints(s, amt, 0);
      return { ...next, chestInventory: { ...next.chestInventory, [chestId]: count - 1 } };
    }
    const rarity = rollRarity();
    const pool = pick === 'weapon' ? WEAPONS : pick === 'aura' ? AURAS : TITLES;
    const item = pickFromRarity(pool, rarity);
    if (!item) {
      result = { type: 'coins', amount: 100, label: '100 Coins' };
      return { ...s, chestInventory: { ...s.chestInventory, [chestId]: count - 1 }, coins: s.coins + 100 };
    }
    const itemType = pick as InventoryItem['type'];
    if (s.inventory.some((i) => i.id === item.id && i.type === itemType)) {
      const duplicateValue = Math.max(25, Math.floor(chest.price * 0.5));
      result = { type: 'coins', amount: duplicateValue, label: `${duplicateValue} Coins (duplicate conversion)` };
      return {
        ...s,
        chestInventory: { ...s.chestInventory, [chestId]: count - 1 },
        coins: s.coins + duplicateValue,
      };
    }
    result = { type: itemType as DropResult['type'], itemId: item.id, rarity, label: item.name };
    return {
      ...s,
      chestInventory: { ...s.chestInventory, [chestId]: count - 1 },
      inventory: [...s.inventory, { id: item.id, type: itemType, obtainedAt: Date.now(), favorite: false }],
    };
  });
  if (result) playSound('reward');
  return result;
}

function buyChest(chestId: string, price: number): boolean {
  if (isSupabaseConfigured()) return false;
  let success = false;
  setState((s) => {
    const chest = getChestById(chestId);
    if (!chest || price !== chest.price || s.coins < chest.price) return s;
    success = true;
    playSound('click');
    return {
      ...s,
      coins: s.coins - chest.price,
      chestInventory: { ...s.chestInventory, [chestId]: (s.chestInventory[chestId] ?? 0) + 1 },
    };
  });
  return success;
}

function equipPet(petId: string) {
  setState((s) => ({ ...s, petId }));
  playSound('click');
}

function unequipPet() {
  setState((s) => ({ ...s, petId: null }));
  playSound('click');
}

function claimBattlePassReward(tier: number, premium: boolean) {
  if (isSupabaseConfigured()) return;
  setState((s) => {
    const rewardTier = getBattlePassReward(tier);
    if (!rewardTier || tier > s.battlePassTier) return s;
    if (premium && !s.battlePassPremium) return s;
    const claimed = premium ? s.battlePassClaimedPremium : s.battlePassClaimedFree;
    if (claimed.includes(tier)) return s;
    const reward = premium ? rewardTier.premiumReward : rewardTier.freeReward;
    let next = { ...s };
    if (reward.type === 'coins') next = { ...next, coins: next.coins + (reward.amount ?? 0) };
    else if (reward.type === 'xp') next = addPoints(next, reward.amount ?? 0, 0);
    else if (reward.type === 'item' && reward.itemId) {
      const itemType: InventoryItem['type'] = reward.itemId.includes('aura')
        ? 'aura'
        : reward.itemId.includes('weapon')
          ? 'weapon'
          : 'title';
      if (!next.inventory.some((i) => i.id === reward.itemId && i.type === itemType)) {
        next = {
          ...next,
          inventory: [...next.inventory, { id: reward.itemId, type: itemType, obtainedAt: Date.now(), favorite: false }],
        };
      }
    }
    playSound('reward');
    return premium
      ? { ...next, battlePassClaimedPremium: [...next.battlePassClaimedPremium, tier] }
      : { ...next, battlePassClaimedFree: [...next.battlePassClaimedFree, tier] };
  });
}

function claimDailyFortune() {
  if (isSupabaseConfigured()) return;
  setState((s) => {
    const today = todayStr();
    if (s.lastFortuneDate === today) return s;
    const luck = 1 + Math.floor(Math.abs(hashString(today)) % 5);
    const quotes = [
      'The System has chosen you. Rise, Hunter.',
      'Shadows gather strength from discipline.',
      'Every gate you clear makes you stronger.',
      'The Monarch within awakens through effort.',
      'Your discipline shapes your destiny.',
    ];
    const quote = quotes[Math.abs(hashString(today + 'q')) % quotes.length];
    const bonusCoins = luck * 20;
    playSound('reward');
    return { ...s, lastFortuneDate: today, lastFortuneLuck: luck, lastFortuneQuote: quote, coins: s.coins + bonusCoins };
  });
}

function claimMilestone(milestoneId: string): boolean {
  let claimed = false;
  setState((s) => {
    if (s.milestoneClaimed.includes(milestoneId)) return s;
    const milestone = getMilestoneById(milestoneId);
    if (!milestone || milestoneProgress(s, milestone) < milestone.threshold) return s;
    claimed = true;
    let next = addPoints(s, milestone.reward.xp, 0);
    next = { ...next, coins: next.coins + milestone.reward.coins };
    const existing = new Set(next.inventory.map((i) => `${i.type}:${i.id}`));
    const rewardItems: InventoryItem[] = [];
    if (milestone.reward.badgeId && !existing.has(`badge:${milestone.reward.badgeId}`)) {
      rewardItems.push({ id: milestone.reward.badgeId, type: 'badge', obtainedAt: Date.now(), favorite: false });
    }
    if (milestone.reward.auraId && !existing.has(`aura:${milestone.reward.auraId}`)) {
      rewardItems.push({ id: milestone.reward.auraId, type: 'aura', obtainedAt: Date.now(), favorite: false });
    }
    playSound('rankup');
    return {
      ...next,
      inventory: [...next.inventory, ...rewardItems],
      milestoneClaimed: [...next.milestoneClaimed, milestoneId],
    };
  });
  if (claimed) dispatchProgressionAction('claim_milestone', { milestoneId });
  return claimed;
}

function prestige() {
  if (isSupabaseConfigured()) return;
  setState((s) => {
    if (s.xp < 12000000) return s;
    playSound('rankup');
    return {
      ...s,
      xp: 0,
      level: 1,
      prestigeLevel: s.prestigeLevel + 1,
      prestigeMultiplier: s.prestigeMultiplier + 0.5,
      coins: s.coins + 100000,
    };
  });
}

function refreshDailyShop() {
  setState((s) => {
    const today = todayStr();
    if (s.dailyShopDate === today && s.dailyShopSeed) return s;
    return { ...s, dailyShopDate: today, dailyShopSeed: crypto.randomUUID() };
  });
}

async function syncLeaderboard(): Promise<boolean> {
  return syncLeaderboardInternal(globalState);
}

function saveWorkoutSession(
  type: WorkoutSessionRecord['type'],
  durationSeconds: number,
  metadata: Record<string, unknown> = {},
): Promise<ProgressionDispatchResult> {
  const safeDuration = Math.max(
    1,
    Math.min(MAX_WORKOUT_SESSION_SECONDS, Math.floor(Number.isFinite(durationSeconds) ? durationSeconds : 1)),
  );
  const localId = typeof metadata.localId === 'string' && metadata.localId.trim() ? metadata.localId.trim() : uid();
  const finalMetadata = { ...metadata, localId };
  const session: WorkoutSessionRecord = { id: localId, type, durationSeconds: safeDuration, completedAt: Date.now() };
  const today = todayStr();
  setState((s) => {
    const firstWorkoutToday = s.lastWorkoutDate !== today || s.workoutsCompletedToday === 0;
    const qualifiesForXp = firstWorkoutToday && safeDuration >= 30;
    let next: AppState = {
      ...s,
      workoutSessions: [...s.workoutSessions, session],
      totalWorkoutSeconds: s.totalWorkoutSeconds + safeDuration,
      lastWorkoutDate: today,
      workoutsCompletedToday: (s.lastWorkoutDate === today ? s.workoutsCompletedToday : 0) + 1,
    };
    next = markDailyTaskActivity(next);
    if (qualifiesForXp) {
      next = addPoints(next, 150, 150);
    } else {
      const existing = next.history.find((h) => h.date === today);
      if (existing) {
        next = { ...next, history: next.history.map((h) => (h.date === today ? { ...h, workoutCompleted: true } : h)) };
      }
    }
    return next;
  });
  playSound('reward');
  const dispatchPromise = dispatchProgressionAction('save_workout_session', {
    type,
    durationSeconds: safeDuration,
    metadata: finalMetadata,
  });
  void dispatchPromise.then((outcome) => {
    if (outcome.status === 'confirmed' || outcome.status === 'local') {
      const deliveryStatus = outcome.status === 'confirmed' ? 'confirmed' : 'local';
      const durationMinutes = Math.max(1, Math.round(safeDuration / 60));
      emitShadowAchievement({
        userId: globalUserId,
        eventType: 'workout_completed',
        sourceModule: 'workout',
        recordId: localId,
        title: `${type.charAt(0).toUpperCase()}${type.slice(1)} session`,
        deliveryStatus,
        metadata: { durationMinutes },
      });
      const totalWorkouts = globalState.workoutSessions.length;
      if (WORKOUT_MILESTONES.has(totalWorkouts)) {
        emitShadowAchievement({
          userId: globalUserId,
          eventType: 'workout_milestone',
          sourceModule: 'workout',
          recordId: String(totalWorkouts),
          title: `${totalWorkouts} Workouts Logged`,
          deliveryStatus,
          idempotencyKey: `${globalUserId}:workout_milestone:${totalWorkouts}`,
          metadata: { count: totalWorkouts },
        });
      }
      if (STREAK_MILESTONES.has(globalState.streak)) {
        emitShadowAchievement({
          userId: globalUserId,
          eventType: 'streak_milestone',
          sourceModule: 'dashboard',
          recordId: String(globalState.streak),
          title: `${globalState.streak}-Day Streak`,
          deliveryStatus,
          idempotencyKey: `${globalUserId}:streak_milestone:${globalState.streak}`,
          metadata: { streak: globalState.streak },
        });
      }
    }
  });
  return dispatchPromise;
}

function claimBossChallenge(bossId: string): boolean {
  let claimed = false;
  let reducedMotion = false;
  setState((s) => {
    if (s.bossDefeated?.[bossId]) return s;
    const def = BOSS_CHALLENGES.find((b) => b.id === bossId);
    if (!def) return s;
    const ev = evaluateRequirement(def.requirement, snapshotFromState(s));
    if (!ev.unlocked) return s;
    claimed = true;
    reducedMotion = Boolean(s.accessibility?.reducedMotion);
    const next = addPoints(s, def.xpReward, def.xpReward);
    const existing = new Set(next.inventory.map((i) => `${i.type}:${i.id}`));
    const additions: InventoryItem[] = [];
    if (def.unlockTitleId && !existing.has(`title:${def.unlockTitleId}`)) {
      additions.push({ id: def.unlockTitleId, type: 'title', obtainedAt: Date.now(), favorite: false });
    }
    if (def.unlockFrameId && !existing.has(`frame:${def.unlockFrameId}`)) {
      additions.push({ id: def.unlockFrameId, type: 'frame', obtainedAt: Date.now(), favorite: false });
    }
    if (def.unlockBadgeId && !existing.has(`badge:${def.unlockBadgeId}`)) {
      additions.push({ id: def.unlockBadgeId, type: 'badge', obtainedAt: Date.now(), favorite: false });
    }
    const achievements =
      def.unlockBadgeId && !next.achievements.some((a) => a.id === def.unlockBadgeId)
        ? [...next.achievements, { id: def.unlockBadgeId, unlockedAt: Date.now() }]
        : next.achievements;
    return {
      ...next,
      bossDefeated: { ...(next.bossDefeated ?? {}), [bossId]: true },
      inventory: [...next.inventory, ...additions],
      achievements,
    };
  });
  if (claimed) {
    playSound('reward');
    void dispatchProgressionAction('claim_boss_challenge', { bossId }).then((outcome) => {
      if ((outcome.status === 'confirmed' || outcome.status === 'local') && !reducedMotion) {
        triggerConfetti(56);
      } else if (outcome.status === 'queued') {
        toast({
          title: 'Saved locally',
          message: 'Boss reward saved locally — waiting for cloud synchronization.',
          type: 'info',
        });
      }
    });
  }
  return claimed;
}

function updateAccessibility(patch: Partial<AccessibilitySettings>) {
  setState((s) => ({
    ...s,
    accessibility: { reducedMotion: false, highContrast: false, compactDensity: false, ...(s.accessibility ?? {}), ...patch },
  }));
  queuePreferencePatch({ accessibility: globalState.accessibility });
}

async function updatePrivacy(patch: Partial<PrivacySettings>): Promise<boolean> {
  setState((s) => ({
    ...s,
    privacy: { showOnLeaderboard: true, ...(s.privacy ?? {}), ...patch },
  }));
  pendingPrefPatch = { ...pendingPrefPatch, privacy: globalState.privacy };
  if (globalCloudLoaded && isSupabaseConfigured()) return syncLeaderboardInternal(globalState);
  return true;
}

function applyLocalRankReward(rankId: string): boolean {
  let claimed = false;
  setState((s) => {
    if (s.rankRewardsClaimed.includes(rankId)) return s;
    const rank = RANKS.find((r) => r.id === rankId);
    if (!rank || s.xp < rank.xpRequired) return s;
    claimed = true;
    const newItems: InventoryItem[] = rank.rewards.map((r) => ({
      id: r.itemId,
      type: r.type as InventoryItem['type'],
      obtainedAt: Date.now(),
      favorite: false,
    }));
    const existing = new Set(s.inventory.map((i) => `${i.type}:${i.id}`));
    const toAdd = newItems.filter((i) => !existing.has(`${i.type}:${i.id}`));
    return {
      ...s,
      inventory: [...s.inventory, ...toAdd],
      rankRewardsClaimed: [...s.rankRewardsClaimed, rankId],
    };
  });
  return claimed;
}

async function claimRankReward(rankId: string): Promise<boolean> {
  const rank = RANKS.find((item) => item.id === rankId);
  if (!rank || globalState.xp < rank.xpRequired || globalState.rankRewardsClaimed.includes(rankId)) {
    return false;
  }

  const hasProgressionCloud = isSupabaseConfigured() && Boolean(globalUserId);
  if (!hasProgressionCloud || missingDispatchRpc) {
    if (!applyLocalRankReward(rankId)) return false;
    const outcome = await dispatchProgressionAction('claim_rank_reward', { rankId });
    if (outcome.status === 'rejected' || outcome.status === 'failed') return false;
    playSound('rankup');
    if (outcome.status === 'queued') {
      toast({
        title: `${rank.name} rewards queued locally`,
        message: 'Saved locally — waiting for cloud synchronization.',
        type: 'info',
      });
      return false;
    }
    emitShadowAchievement({
      userId: globalUserId,
      eventType: 'rank_reward_claimed',
      sourceModule: 'profile',
      recordId: rankId,
      title: `${rank.name} Reward Claimed`,
      deliveryStatus: outcome.status === 'confirmed' ? 'confirmed' : 'local',
    });
    return true;
  }

  // Online claims are server-first. The returned authoritative state updates the
  // inventory only after the server verifies the XP threshold and reward mapping.
  const outcome = await dispatchProgressionAction('claim_rank_reward', { rankId });
  if (outcome.status === 'rejected' || outcome.status === 'failed') return false;

  if (outcome.status === 'queued') {
    // If the RPC disappeared during this request, keep local loadout synced while queued.
    if (missingDispatchRpc && !globalState.rankRewardsClaimed.includes(rankId)) {
      applyLocalRankReward(rankId);
    }
    toast({
      title: `${rank.name} rewards queued locally`,
      message: 'Saved locally — waiting for cloud synchronization.',
      type: 'info',
    });
    return false;
  }

  playSound('rankup');
  emitShadowAchievement({
    userId: globalUserId,
    eventType: 'rank_reward_claimed',
    sourceModule: 'profile',
    recordId: rankId,
    title: `${rank.name} Reward Claimed`,
    deliveryStatus: outcome.status === 'confirmed' ? 'confirmed' : 'local',
  });
  return true;
}

async function claimAllRankRewards(): Promise<string[]> {
  const claimable = getClaimableRankIds(globalState.xp, globalState.rankRewardsClaimed);
  const claimedIds: string[] = [];
  for (const rankId of claimable) {
    if (await claimRankReward(rankId)) {
      claimedIds.push(rankId);
    }
  }
  return claimedIds;
}

function updateStudyGoals(patch: Partial<StudyGoals>) {
  setState((s) => {
    const nextGoals = normalizeStudyGoals({
      ...(s.studyGoals ?? DEFAULT_STUDY_GOALS),
      ...patch,
    });
    return { ...s, studyGoals: nextGoals };
  });
  const nextGoals = globalState.studyGoals;
  queuePreferencePatch({ studyGoals: nextGoals });
  if (isSupabaseConfigured() && globalUserId && nextGoals && !missingStudyCloudSchema) {
    void supabase
      .from('study_goals')
      .upsert(
        {
          user_id: globalUserId,
          daily_target_minutes: nextGoals.dailyTargetMinutes,
          weekly_target_minutes: nextGoals.weeklyTargetMinutes,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      .then(({ error }) => {
        if (error) {
          if (isMissingSchemaError(error, 'study_goals')) {
            missingStudyCloudSchema = true;
          } else {
            console.warn('[updateStudyGoals] cloud table sync skipped:', error);
          }
        }
      });
  }
}

function completeStudySession(input: {
  subjectId: string | null;
  subjectTitle: string;
  subjectColor?: string;
  durationSeconds: number;
  startedAt: number;
  endedAt?: number;
  notes?: string;
  localId?: string;
}): {
  recorded: boolean;
  xpAwarded: number;
  session: StudySession | null;
  dispatchPromise: Promise<ProgressionDispatchResult>;
} {
  const safeDuration = Math.max(
    1,
    Math.min(MAX_STUDY_SESSION_SECONDS, Math.floor(Number.isFinite(input.durationSeconds) ? input.durationSeconds : 1)),
  );
  const localId = typeof input.localId === 'string' && input.localId.trim() ? input.localId.trim().slice(0, 80) : uid();
  if (hasCompletedStudyLocalId(globalState.studySessions ?? [], localId)) {
    return {
      recorded: false,
      xpAwarded: 0,
      session: null,
      dispatchPromise: Promise.resolve({ status: 'rejected', queued: false, reason: 'Already recorded' }),
    };
  }

  const today = todayStr();
  const cleanSubjectTitle = input.subjectTitle.trim().slice(0, 60) || 'Unassigned Focus';
  const cleanSubjectColor = sanitizeStudyColor(input.subjectColor);
  const cleanNotes = typeof input.notes === 'string' ? input.notes.trim().slice(0, 500) : '';
  const endedAtMs =
    typeof input.endedAt === 'number' && Number.isFinite(input.endedAt) ? input.endedAt : Date.now();
  const startedAtMs =
    typeof input.startedAt === 'number' && Number.isFinite(input.startedAt)
      ? input.startedAt
      : endedAtMs - safeDuration * 1000;

  let createdSession: StudySession | null = null;
  let awardedXp = 0;

  setState((s) => {
    if (hasCompletedStudyLocalId(s.studySessions ?? [], localId)) return s;
    const currentStudyDailyXp = s.studyDailyXpDate === today ? (s.dailyStudyXp ?? 0) : 0;
    const xpResult = calculateStudySessionXp({
      durationSeconds: safeDuration,
      todayStudyXp: currentStudyDailyXp,
      todayTotalXp: s.dailyXp,
      dailyTotalXpCap: s.dailyCap,
    });
    const xpPreview = xpResult.xpAwarded;
    const session: StudySession = {
      id: localId,
      localId,
      subjectId: input.subjectId,
      subjectTitle: cleanSubjectTitle,
      subjectColor: cleanSubjectColor,
      durationSeconds: safeDuration,
      startedAt: startedAtMs,
      endedAt: endedAtMs,
      dateKey: today,
      xpAwarded: xpPreview,
      notes: cleanNotes,
    };
    createdSession = session;
    awardedXp = xpPreview;

    let next: AppState = {
      ...s,
      studySessions: [session, ...(s.studySessions ?? [])].slice(0, 500),
      totalStudySeconds: (s.totalStudySeconds ?? 0) + safeDuration,
      studyDailyXpDate: today,
      dailyStudyXp: currentStudyDailyXp + xpPreview,
    };
    if (safeDuration >= 300) {
      next = markDailyTaskActivity(next);
    }
    if (xpPreview > 0) {
      next = addPoints(next, xpPreview, xpPreview);
    }
    return next;
  });

  if (!createdSession) {
    return {
      recorded: false,
      xpAwarded: 0,
      session: null,
      dispatchPromise: Promise.resolve({ status: 'rejected', queued: false, reason: 'Already recorded' }),
    };
  }

  const dispatchPromise = dispatchProgressionAction('complete_study_session', {
    subjectId: input.subjectId,
    subjectTitle: cleanSubjectTitle,
    subjectColor: cleanSubjectColor,
    durationSeconds: safeDuration,
    startedAt: new Date(startedAtMs).toISOString(),
    endedAt: new Date(endedAtMs).toISOString(),
    notes: cleanNotes,
    localId,
  });
  void dispatchPromise.then((outcome) => {
    if (outcome.status === 'confirmed' || outcome.status === 'local') {
      const deliveryStatus = outcome.status === 'confirmed' ? 'confirmed' : 'local';
      const durationMinutes = Math.max(1, Math.round(safeDuration / 60));
      emitShadowAchievement({
        userId: globalUserId,
        eventType: 'study_session_completed',
        sourceModule: 'study',
        recordId: localId,
        title: cleanSubjectTitle,
        deliveryStatus,
        metadata: { durationMinutes, xp: awardedXp },
      });
      if (safeDuration >= 300 && STREAK_MILESTONES.has(globalState.streak)) {
        emitShadowAchievement({
          userId: globalUserId,
          eventType: 'streak_milestone',
          sourceModule: 'dashboard',
          recordId: String(globalState.streak),
          title: `${globalState.streak}-Day Streak`,
          deliveryStatus,
          idempotencyKey: `${globalUserId}:streak_milestone:${globalState.streak}`,
          metadata: { streak: globalState.streak },
        });
      }
    }
  });
  playSound(awardedXp > 0 ? 'reward' : 'task');

  return { recorded: true, xpAwarded: awardedXp, session: createdSession, dispatchPromise };
}

async function loadFromCloud(userId: string, preferredUsername?: string) {
  const generation = ++cloudLoadGeneration;
  globalUserId = userId;
  setActiveSyncUser(userId);
  globalCloudError = null;
  dailyResetDone = false;
  pendingPrefPatch = {};
  cloudQueue = Promise.resolve();
  missingDispatchRpc = false;
  missingPreferencesRpc = false;
  missingLeaderboardSyncRpc = false;
  missingStudyCloudSchema = false;

  if (!isSupabaseConfigured()) {
    let offline = readScopedFallbackState(userId);
    if (!offline) {
      const idbSnap = await loadOfflineSnapshot<AppState>(userId, 'store');
      if (idbSnap?.data) {
        offline = normalizeLoadedState(idbSnap.data, createDefaultState());
      }
    }
    if (!offline) {
      offline = readOfflineState();
    }
    if (offline) {
      globalState = offline;
      writeScopedFallbackState(userId, offline, null);
    } else if (preferredUsername && preferredUsername.trim()) {
      globalState = { ...createDefaultState(), username: preferredUsername.trim().slice(0, 20) };
      writeScopedFallbackState(userId, globalState, null);
    } else {
      globalState = createDefaultState();
    }
    if (generation === cloudLoadGeneration) {
      globalCloudLoaded = true;
      globalCloudError = null;
      reportDomainSync('store', {
        status: 'local',
        detail: 'Local workspace · not cloud-synced',
        missingMigration: false,
        lastError: null,
      });
      notify();
    }
    return;
  }

  const hydrateFromLocalCache = async (): Promise<boolean> => {
    let cached = readScopedFallbackState(userId);
    if (!cached) {
      const idbSnap = await loadOfflineSnapshot<AppState>(userId, 'store');
      if (idbSnap?.data) {
        cached = normalizeLoadedState(idbSnap.data, createDefaultState());
      }
    }
    if (generation !== cloudLoadGeneration || globalUserId !== userId) return false;
    if (cached) {
      globalState = cached;
      notify();
      return true;
    }
    if (preferredUsername && preferredUsername.trim()) {
      globalState = { ...createDefaultState(), username: preferredUsername.trim().slice(0, 20) };
      notify();
      return true;
    }
    return false;
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await hydrateFromLocalCache();
    if (generation === cloudLoadGeneration && globalUserId === userId) {
      globalCloudLoaded = true;
      globalCloudError = null;
      const queue = readSyncQueue(userId);
      const hasPending =
        Object.keys(pendingPrefPatch).length > 0 || queue.some((op) => op.kind === 'prefs' || op.kind === 'rpc');
      reportDomainSync('store', {
        status: 'offline',
        missingMigration: false,
        lastError: null,
        detail: hasPending ? 'Offline · showing cached state with queued changes' : 'Offline · showing cached state',
      });
      notify();
    }
    return;
  }

  let loadedOk = false;
  try {
    reportDomainSync('store', { status: 'syncing', detail: 'Loading cloud state…' });
    let stateQuery = await supabase.from('user_state').select('state, updated_at').eq('user_id', userId).maybeSingle();
    if (stateQuery.error && String(stateQuery.error.message || '').toLowerCase().includes('updated_at')) {
      const fallbackQuery = await supabase.from('user_state').select('state').eq('user_id', userId).maybeSingle();
      stateQuery = {
        ...fallbackQuery,
        data: fallbackQuery.data ? { state: fallbackQuery.data.state, updated_at: null } : null,
      } as typeof stateQuery;
    }
    const profileRes = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();

    if (stateQuery.error) throw stateQuery.error;
    if (profileRes.error) console.warn('[loadFromCloud] profile username lookup skipped:', profileRes.error);
    if (generation !== cloudLoadGeneration || globalUserId !== userId) return;

    const canonicalProfileName =
      typeof profileRes.data?.username === 'string' && profileRes.data.username.trim()
        ? profileRes.data.username.trim().slice(0, 20)
        : undefined;

    const queue = readSyncQueue(userId);
    const scopedLocal = readScopedFallbackState(userId);

    if (stateQuery.data?.state) {
      const serverNormalized = normalizeLoadedState(stateQuery.data.state as AppState, createDefaultState());
      let nextState: AppState =
        canonicalProfileName && serverNormalized.username !== canonicalProfileName
          ? { ...serverNormalized, username: canonicalProfileName }
          : serverNormalized;

      if (
        scopedLocal &&
        shouldPreserveLocalProgressionSnapshot(queue, scopedLocal.lastDailyResetDate, serverNormalized.lastDailyResetDate)
      ) {
        const merged = { ...nextState };
        for (const key of SERVER_AUTHORITATIVE_KEYS) {
          (merged as Record<string, unknown>)[key] = scopedLocal[key];
        }
        nextState = merged;
      }

      const lwwWinner = resolveLwwTimestamp(
        readPrefLocalUpdatedAt(userId),
        (stateQuery.data as { updated_at?: string | null }).updated_at,
      );
      if (hasPendingPrefOps(queue) || lwwWinner === 'local') {
        const queuedPrefPatch = queue
          .filter((op) => op.kind === 'prefs')
          .reduce<Record<string, unknown>>((acc, op) => ({ ...acc, ...op.payload }), {});
        if (Object.keys(queuedPrefPatch).length > 0) {
          nextState = normalizeLoadedState({ ...nextState, ...queuedPrefPatch } as AppState, createDefaultState());
        }
      }

      globalState = nextState;
      notify();
    } else {
      const fallbackName = canonicalProfileName || preferredUsername?.trim().slice(0, 20);
      if (scopedLocal) {
        globalState =
          fallbackName && scopedLocal.username !== fallbackName
            ? { ...scopedLocal, username: fallbackName }
            : scopedLocal;
      } else {
        globalState = fallbackName ? { ...createDefaultState(), username: fallbackName } : createDefaultState();
      }
      notify();
      const initPatch: Record<string, unknown> = {
        backgroundType: globalState.backgroundType || 'default',
      };
      if (!canonicalProfileName && fallbackName) {
        initPatch.username = fallbackName;
      }
      void savePreferencesRpcInternal(initPatch);
    }

    const { data: sessions, error: sessionsError } = await supabase
      .from('workout_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false })
      .limit(500);
    if (sessionsError) throw sessionsError;
    if (generation !== cloudLoadGeneration || globalUserId !== userId) return;

    const pendingWorkoutOps = queue.some((op) => op.kind === 'rpc' && op.action === 'save_workout_session');
    if (Array.isArray(sessions) && (!pendingWorkoutOps || sessions.length > 0)) {
      globalState = {
        ...globalState,
        workoutSessions: sessions.map((sess: WorkoutSessionRow) => ({
          id: sess.id,
          type: sess.workout_type,
          durationSeconds: sess.duration_seconds,
          completedAt: new Date(sess.completed_at).getTime(),
        })),
        totalWorkoutSeconds: sessions.reduce((acc: number, sess: WorkoutSessionRow) => acc + sess.duration_seconds, 0),
      };
      notify();
    }

    const [studySessRes, studyGoalRes] = await Promise.all([
      supabase
        .from('study_sessions')
        .select('id, subject_id, local_id, subject_title, subject_color, duration_seconds, started_at, ended_at, date_key, xp_awarded, notes')
        .eq('user_id', userId)
        .order('ended_at', { ascending: false })
        .limit(500),
      supabase
        .from('study_goals')
        .select('daily_target_minutes, weekly_target_minutes')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    if (generation !== cloudLoadGeneration || globalUserId !== userId) return;

    if (studySessRes.error && isMissingSchemaError(studySessRes.error, 'study_sessions')) {
      missingStudyCloudSchema = true;
    }
    if (studyGoalRes.error && isMissingSchemaError(studyGoalRes.error, 'study_goals')) {
      missingStudyCloudSchema = true;
    }
    if (!studySessRes.error && Array.isArray(studySessRes.data)) {
      const mappedStudy: StudySession[] = studySessRes.data.map((row: StudySessionRow) => {
        const startedMs = new Date(row.started_at).getTime();
        const endedMs = new Date(row.ended_at).getTime();
        return {
          id: row.id,
          localId: row.local_id ?? row.id,
          subjectId: row.subject_id,
          subjectTitle: row.subject_title || 'Unassigned Focus',
          subjectColor: sanitizeStudyColor(row.subject_color),
          durationSeconds: Math.max(1, Number(row.duration_seconds) || 1),
          startedAt: Number.isFinite(startedMs) ? startedMs : Date.now(),
          endedAt: Number.isFinite(endedMs) ? endedMs : Date.now(),
          dateKey: row.date_key || todayStr(),
          xpAwarded: Math.max(0, Number(row.xp_awarded) || 0),
          notes: row.notes || '',
        };
      });
      const pendingStudyLocalIds = new Set(
        queue
          .filter((op) => op.kind === 'rpc' && op.action === 'complete_study_session' && typeof op.payload?.localId === 'string')
          .map((op) => String(op.payload.localId)),
      );
      const reconciledStudy = reconcileStudySessionsFromCloud(
        mappedStudy,
        globalState.studySessions ?? [],
        pendingStudyLocalIds,
        todayStr(),
      );
      globalState = {
        ...globalState,
        ...reconciledStudy,
      };
      notify();
    }
    if (!studyGoalRes.error && studyGoalRes.data) {
      globalState = {
        ...globalState,
        studyGoals: normalizeStudyGoals({
          dailyTargetMinutes: studyGoalRes.data.daily_target_minutes,
          weeklyTargetMinutes: studyGoalRes.data.weekly_target_minutes,
        }),
      };
      notify();
    }
    writeScopedFallbackState(userId, globalState, Date.now());
    loadedOk = true;
    globalCloudError = null;
  } catch (err) {
    if (generation === cloudLoadGeneration && globalUserId === userId) {
      console.error('[loadFromCloud] error:', err);
      const isNetworkErr = isNetworkSyncError(err) || (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (isNetworkErr) {
        const hydrated = await hydrateFromLocalCache();
        if (generation !== cloudLoadGeneration || globalUserId !== userId) return;
        if (hydrated) {
          loadedOk = true;
          globalCloudError = null;
          reportDomainSync('store', {
            status: 'offline',
            missingMigration: false,
            lastError: null,
            detail: 'Offline · showing cached state',
          });
          return;
        }
      }
      globalCloudError =
        err instanceof Error && err.message ? err.message : 'Unable to load your saved progress from STRYVEN Cloud.';
      loadedOk = false;
      updateStoreSyncStatus({
        status: isNetworkErr ? 'offline' : 'error',
        lastError: globalCloudError,
      });
    }
  } finally {
    if (generation === cloudLoadGeneration && globalUserId === userId) {
      globalCloudLoaded = loadedOk;
      if (loadedOk) updateStoreSyncStatus();
      notify();
      if (loadedOk) void replayPendingProgressionActions(userId);
    }
  }
}

async function retryCloudLoad(): Promise<void> {
  if (!globalUserId) return;
  await loadFromCloud(globalUserId, globalState.username);
}

async function retrySyncNow(): Promise<void> {
  if (!isSupabaseConfigured()) {
    updateStoreSyncStatus();
    return;
  }
  if (!globalUserId) return;
  if (!globalCloudLoaded) {
    await retryCloudLoad();
  } else {
    reportDomainSync('store', { status: 'syncing', detail: 'Syncing pending changes…' });
    await flushPreferencesInternal();
    await replayPendingProgressionActions(globalUserId);
    await syncLeaderboardInternal(globalState);
    updateStoreSyncStatus();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('stryven-cloud-sync-tick'));
  }
}

async function saveToCloud(userId: string): Promise<boolean> {
  if (!userId || userId !== globalUserId || !globalCloudLoaded) return false;
  return flushPreferencesInternal();
}

function setUserId(userId: string | null) {
  if (userId) {
    if (globalUserId !== userId) {
      flushSave();
      cloudLoadGeneration++;
      globalUserId = userId;
      setActiveSyncUser(userId);
      globalCloudLoaded = false;
      globalCloudError = null;
      dailyResetDone = false;
      pendingPrefPatch = {};
      missingDispatchRpc = false;
      missingPreferencesRpc = false;
      missingLeaderboardSyncRpc = false;
      missingStudyCloudSchema = false;
      globalState = createDefaultState();
      notify();
    }
  } else {
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (leaderboardSyncTimer !== null) {
      window.clearTimeout(leaderboardSyncTimer);
      leaderboardSyncTimer = null;
    }
    pendingPrefPatch = {};
    cloudQueue = Promise.resolve();
    cloudLoadGeneration++;
    globalUserId = null;
    setActiveSyncUser(null);
    globalCloudLoaded = false;
    globalCloudError = null;
    dailyResetDone = false;
    missingDispatchRpc = false;
    missingPreferencesRpc = false;
    missingLeaderboardSyncRpc = false;
    missingStudyCloudSchema = false;
    clearSessionRankCelebrations();
    globalState = createDefaultState();
    notify();
  }
}

interface WorkoutSessionRow {
  id: string;
  workout_type: WorkoutSessionRecord['type'];
  duration_seconds: number;
  completed_at: string;
}

interface StudySessionRow {
  id: string;
  subject_id: string | null;
  local_id: string | null;
  subject_title: string;
  subject_color: string;
  duration_seconds: number;
  started_at: string;
  ended_at: string;
  date_key: string;
  xp_awarded: number;
  notes: string;
}

export interface StoreActions {
  state: AppState;
  activeUserId: string | null;
  cloudLoaded: boolean;
  cloudError: string | null;
  syncSnapshot: SyncSnapshot;
  retryCloudLoad: () => Promise<void>;
  retrySyncNow: () => Promise<void>;
  updateProfile: (
    patch: Partial<Pick<AppState, 'username' | 'avatar' | 'avatarColor' | 'bannerColor' | 'nameColor' | 'theme'>>,
  ) => Promise<boolean>;
  toggleCoreTask: (id: string) => void;
  toggleCustomTask: (id: string) => void;
  addCustomTask: (label: string, emoji: string, points: number) => boolean;
  updateCustomTask: (id: string, patch: { label?: string; emoji?: string; points?: number }) => void;
  deleteCustomTask: (id: string) => void;
  addMainTask: (data: {
    label: string;
    emoji: string;
    points: number;
    description?: string;
    category?: 'body' | 'mind' | 'spirit' | 'work';
  }) => boolean;
  updateMainTask: (
    id: string,
    patch: {
      label?: string;
      emoji?: string;
      points?: number;
      description?: string;
      category?: 'body' | 'mind' | 'spirit' | 'work';
      enabled?: boolean;
    },
  ) => void;
  deleteMainTask: (id: string) => void;
  reorderMainTask: (id: string, direction: 'up' | 'down') => void;
  toggleExercise: (dayId: 'push' | 'pull' | 'leg', exerciseId: string) => void;
  addExercise: (
    dayId: 'push' | 'pull' | 'leg',
    name: string,
    sets: number,
    reps: string,
    section: 'stretching' | 'main' | 'plyometric',
  ) => void;
  updateExercise: (
    dayId: 'push' | 'pull' | 'leg',
    exerciseId: string,
    patch: { name?: string; sets?: number; reps?: string },
  ) => void;
  deleteExercise: (dayId: 'push' | 'pull' | 'leg', exerciseId: string) => void;
  addScheduleSlot: (slot: { start: string; end: string; label: string; color: string }) => void;
  updateScheduleSlot: (id: string, patch: { start?: string; end?: string; label?: string; color?: string }) => void;
  toggleScheduleSlot: (id: string) => void;
  deleteScheduleSlot: (id: string) => void;
  clearDungeon: (dungeonId: string) => DropResult[];
  damageBoss: (amount: number) => DropResult[];
  clearSecretDungeon: (dungeonId: string) => DropResult[];
  claimLoginReward: () => { reward: DailyLoginReward; newIndex: number } | null;
  spinWheel: () => DropResult | null;
  claimChallenge: (challengeId: string) => boolean;
  claimWeeklyMission: (missionId: string) => boolean;
  claimBossChallenge: (bossId: string) => boolean;
  updateAccessibility: (patch: Partial<AccessibilitySettings>) => void;
  updatePrivacy: (patch: Partial<PrivacySettings>) => Promise<boolean>;
  equipItem: (type: 'aura' | 'weapon' | 'title' | 'shield' | 'frame' | 'background', itemId: string) => void;
  unequipItem: (type: 'aura' | 'weapon' | 'title' | 'shield' | 'frame' | 'background') => void;
  toggleFavorite: (itemId: string) => void;
  addItem: (item: { id: string; type: InventoryItem['type'] }) => void;
  setCustomBackground: (dataUrl: string | null) => void;
  setBackgroundVideo: (dataUrl: string | null) => void;
  setBackgroundType: (type: 'default' | 'image' | 'video' | 'animated') => void;
  setBackgroundBlur: (n: number) => void;
  setBackgroundDarken: (n: number) => void;
  setBackgroundBrightness: (n: number) => void;
  setSelectedBackground: (id: string | null) => void;
  toggleSound: () => void;
  updateNotifications: (patch: Partial<AppState['notifications']>) => void;
  sendChat: (text: string) => void;
  addAIMessage: (text: string) => void;
  clearChat: () => void;
  addFriend: (name: string) => void;
  removeFriend: (id: string) => void;
  sendMotivation: (id: string) => void;
  setNote: (date: string, text: string) => void;
  resetAll: () => void;
  completeStoryMission: (missionId: string, reward: { xp: number; coins: number }) => void;
  setStoryChoice: (chapterId: string, choiceId: string) => void;
  defeatStoryBoss: (bossId: string) => void;
  extractShadow: (bossId: string) => boolean;
  advanceStoryChapter: () => void;
  setStoryMission: (missionIndex: number) => void;
  interactNPC: (npcId: string, repChange: number) => void;
  unlockLore: (loreId: string) => void;
  unlockStoryAchievement: (achievementId: string) => void;
  unlockAchievements: (ids: string[]) => void;
  removeAchievements: (ids: string[]) => void;
  foundEasterEgg: (id: string) => void;
  engageBoss: (bossId: string) => void;
  attackBoss: (bossId: string, damage: number) => DropResult[];
  openChest: (chestId: string) => DropResult | null;
  buyChest: (chestId: string, price: number) => boolean;
  equipPet: (petId: string) => void;
  unequipPet: () => void;
  claimBattlePassReward: (tier: number, premium: boolean) => void;
  claimDailyFortune: () => void;
  claimMilestone: (milestoneId: string) => boolean;
  prestige: () => void;
  refreshDailyShop: () => void;
  syncLeaderboard: () => Promise<boolean>;
  saveWorkoutSession: (
    type: WorkoutSessionRecord['type'],
    durationSeconds: number,
    metadata?: Record<string, unknown>,
  ) => Promise<ProgressionDispatchResult>;
  claimRankReward: (rankId: string) => Promise<boolean>;
  claimAllRankRewards: () => Promise<string[]>;
  updateStudyGoals: (patch: Partial<StudyGoals>) => void;
  completeStudySession: (input: {
    subjectId: string | null;
    subjectTitle: string;
    subjectColor?: string;
    durationSeconds: number;
    startedAt: number;
    endedAt?: number;
    notes?: string;
    localId?: string;
  }) => {
    recorded: boolean;
    xpAwarded: number;
    session: StudySession | null;
    dispatchPromise: Promise<ProgressionDispatchResult>;
  };
  loadFromCloud: (userId: string, preferredUsername?: string) => Promise<void>;
  saveToCloud: (userId: string) => Promise<boolean>;
  setUserId: (userId: string | null) => void;
}

const STATIC_ACTIONS = {
  retryCloudLoad,
  retrySyncNow,
  updateProfile,
  toggleCoreTask,
  toggleCustomTask,
  addCustomTask,
  updateCustomTask,
  deleteCustomTask,
  addMainTask,
  updateMainTask,
  deleteMainTask,
  reorderMainTask,
  toggleExercise,
  addExercise,
  updateExercise,
  deleteExercise,
  addScheduleSlot,
  updateScheduleSlot,
  toggleScheduleSlot,
  deleteScheduleSlot,
  clearDungeon,
  damageBoss,
  clearSecretDungeon,
  claimLoginReward,
  spinWheel,
  claimChallenge,
  claimWeeklyMission,
  claimBossChallenge,
  updateAccessibility,
  updatePrivacy,
  equipItem,
  unequipItem,
  toggleFavorite,
  addItem,
  setCustomBackground,
  setBackgroundVideo,
  setBackgroundType,
  setBackgroundBlur,
  setBackgroundDarken,
  setBackgroundBrightness,
  setSelectedBackground,
  toggleSound,
  updateNotifications,
  sendChat,
  addAIMessage,
  clearChat,
  addFriend,
  removeFriend,
  sendMotivation,
  setNote,
  resetAll,
  completeStoryMission,
  setStoryChoice,
  defeatStoryBoss,
  extractShadow,
  advanceStoryChapter,
  setStoryMission,
  interactNPC,
  unlockLore,
  unlockStoryAchievement,
  unlockAchievements,
  removeAchievements,
  foundEasterEgg,
  engageBoss,
  attackBoss,
  openChest,
  buyChest,
  equipPet,
  unequipPet,
  claimBattlePassReward,
  claimDailyFortune,
  claimMilestone,
  prestige,
  refreshDailyShop,
  syncLeaderboard,
  saveWorkoutSession,
  claimRankReward,
  claimAllRankRewards,
  updateStudyGoals,
  completeStudySession,
  loadFromCloud,
  saveToCloud,
  setUserId,
};

export const StoreContext = createContext<StoreActions | null>(null);

export function useStoreSubscription(): StoreActions {
  const [, forceRender] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    listeners.add(forceRender);
    const unsubscribeSync = subscribeSyncSnapshot(forceRender);
    return () => {
      listeners.delete(forceRender);
      unsubscribeSync();
    };
  }, [forceRender]);

  return {
    state: globalState,
    activeUserId: globalUserId,
    cloudLoaded: globalCloudLoaded,
    cloudError: globalCloudError,
    syncSnapshot: getCombinedSyncSnapshot(globalUserId),
    ...STATIC_ACTIONS,
  };
}

export function useStoreLifecycleEffects(state: AppState, cloudLoaded: boolean, activeUserId: string | null) {
  useEffect(() => {
    if (dailyResetDone || !cloudLoaded) return;
    dailyResetDone = true;
    doDailyReset();
  }, [cloudLoaded]);

  useEffect(() => {
    if (!cloudLoaded) return;
    const onOnline = () => {
      void retrySyncNow();
    };
    const onOffline = () => {
      updateStoreSyncStatus();
    };
    const onRetryRequested = () => {
      void retrySyncNow();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(SYNC_RETRY_REQUEST_EVENT, onRetryRequested);

    const checkAndReset = () => {
      const today = todayStr();
      if (globalState.lastDailyResetDate !== today) {
        dailyResetDone = true;
        doDailyReset();
      }
    };
    const interval = window.setInterval(checkAndReset, 30000);
    const onFocus = () => {
      checkAndReset();
      if (activeUserId && isSupabaseConfigured() && readSyncQueue(activeUserId).length > 0) {
        void retrySyncNow();
      }
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(SYNC_RETRY_REQUEST_EVENT, onRetryRequested);
    };
  }, [cloudLoaded, activeUserId]);

  useEffect(() => {
    if (!cloudLoaded || !activeUserId || !isSupabaseConfigured()) return;
    const tables = [
      'user_state',
      'workout_plans',
      'workout_sessions',
      'study_subjects',
      'study_tasks',
      'study_revisions',
      'study_goals',
      'study_sessions',
    ] as const;

    let channel = supabase.channel(`stryven-sync:${activeUserId}`);
    for (const table of tables) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `user_id=eq.${activeUserId}` },
        () => {
          window.dispatchEvent(new CustomEvent('stryven-realtime-domain', { detail: { table } }));
          if (table === 'user_state' && !replayInFlight) {
            const pendingStore = readSyncQueue(activeUserId).some(
              (op) => op.kind === 'rpc' || op.kind === 'prefs',
            );
            if (!pendingStore && Object.keys(pendingPrefPatch).length === 0) {
              void loadFromCloud(activeUserId, globalState.username);
            }
          }
        },
      );
    }
    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [cloudLoaded, activeUserId]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !cloudLoaded) return;
    if (leaderboardSyncTimer) window.clearTimeout(leaderboardSyncTimer);
    leaderboardSyncTimer = window.setTimeout(() => {
      void syncLeaderboardInternal(globalState);
    }, 4000);
    return () => {
      if (leaderboardSyncTimer) window.clearTimeout(leaderboardSyncTimer);
    };
  }, [
    state.xp,
    state.totalPoints,
    state.streak,
    state.username,
    state.equipped.aura,
    state.privacy?.showOnLeaderboard,
    cloudLoaded,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushSave();
      } else if (document.visibilityState === 'visible' && globalCloudLoaded && globalUserId && isSupabaseConfigured()) {
        void replayPendingProgressionActions(globalUserId);
      }
    };
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushSave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);
}

export function useStore(): StoreActions {
  const ctx = useContext(StoreContext);
  if (ctx) return ctx;
  // eslint-disable-next-line react-hooks/rules-of-hooks -- Intentional fallback when consumed outside StoreProvider.
  return useStoreSubscription();
}

export { RARITY_META };
