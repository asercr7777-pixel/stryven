import {
  mergeOfflineQueueRecords,
  readUserQueueFromIndexedDb,
  replaceUserQueueInIndexedDb,
  requestBackgroundSync,
  saveOfflineMeta,
} from './offlineDb';

export type SyncStateStatus = 'saved' | 'local' | 'syncing' | 'offline' | 'pending' | 'error' | 'storage-error';

export type SyncDomain = 'store' | 'workout' | 'study' | 'rules';

export type QueuedSyncOpKind =
  | 'prefs'
  | 'rpc'
  | 'workout_plan'
  | 'study_subject'
  | 'study_task'
  | 'study_revision'
  | 'study_goals'
  | 'personal_element'
  | 'personal_rule'
  | 'personal_rule_completion'
  | 'personal_rule_reversal';

export interface QueuedSyncOp {
  id: string;
  userId: string;
  kind: QueuedSyncOpKind;
  action?: string;
  todayKey?: string;
  entityId?: string;
  op?: 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  lastError?: string;
  nextRetryAt?: number;
  permanent?: boolean;
}

export interface DomainSyncState {
  status: SyncStateStatus;
  detail: string;
  lastSyncedAt: number | null;
  lastError: string | null;
  missingMigration: boolean;
}

export interface SyncSnapshot {
  status: SyncStateStatus;
  detail: string;
  pendingCount: number;
  lastSyncedAt: number | null;
  lastError: string | null;
  missingMigration: boolean;
  domains: Record<SyncDomain, DomainSyncState>;
}

export const SYNC_QUEUE_STORAGE_PREFIX = 'stryven-sync-queue-v1';
export const SYNC_PREF_META_PREFIX = 'stryven-sync-pref-meta-v1';
export const SYNC_RETRY_REQUEST_EVENT = 'stryven-sync-retry-requested';

const DEFAULT_DOMAIN_STATE: DomainSyncState = {
  status: 'local',
  detail: 'Saved locally · awaiting cloud sync',
  lastSyncedAt: null,
  lastError: null,
  missingMigration: false,
};

const domainStates: Record<SyncDomain, DomainSyncState> = {
  store: { ...DEFAULT_DOMAIN_STATE },
  workout: { ...DEFAULT_DOMAIN_STATE },
  study: { ...DEFAULT_DOMAIN_STATE },
  rules: { ...DEFAULT_DOMAIN_STATE },
};

let activeSyncUserId: string | null = null;
const syncListeners = new Set<() => void>();

function notifySyncListeners() {
  syncListeners.forEach((listener) => listener());
}

export function setActiveSyncUser(userId: string | null): void {
  activeSyncUserId = userId;
  if (!userId) {
    domainStates.store = { ...DEFAULT_DOMAIN_STATE };
    domainStates.workout = { ...DEFAULT_DOMAIN_STATE };
    domainStates.study = { ...DEFAULT_DOMAIN_STATE };
    domainStates.rules = { ...DEFAULT_DOMAIN_STATE };
  } else {
    void hydrateSyncQueueFromIndexedDb(userId);
  }
  notifySyncListeners();
}

export async function hydrateSyncQueueFromIndexedDb(userId: string | null): Promise<QueuedSyncOp[]> {
  if (!userId || typeof window === 'undefined') return [];
  const local = readSyncQueue(userId);
  const idbRows = (await readUserQueueFromIndexedDb(userId)) as QueuedSyncOp[];
  if (idbRows.length === 0) return local;
  const merged = mergeOfflineQueueRecords(userId, local, idbRows);
  if (merged.length !== local.length) {
    try {
      window.localStorage.setItem(syncQueueStorageKey(userId), JSON.stringify(merged));
      notifySyncListeners();
    } catch {
      /* keep IndexedDB copy intact even if localStorage is full */
    }
  }
  return merged;
}

export function reportDomainSync(domain: SyncDomain, patch: Partial<DomainSyncState>): void {
  domainStates[domain] = {
    ...domainStates[domain],
    ...patch,
  };
  notifySyncListeners();
}

export function subscribeSyncSnapshot(listener: () => void): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

export function requestGlobalSyncRetry(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SYNC_RETRY_REQUEST_EVENT));
  }
}

// Keep UI connectivity indicator accurate immediately on online/offline transitions
// and wake sync queues cleanly when the tab becomes visible or regains focus (throttled).
if (typeof window !== 'undefined') {
  let lastAutoWakeAt = 0;
  const triggerThrottledWake = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!activeSyncUserId) return;
    const now = Date.now();
    if (now - lastAutoWakeAt < 15_000) return;
    lastAutoWakeAt = now;
    requestGlobalSyncRetry();
  };

  window.addEventListener('offline', () => {
    notifySyncListeners();
  });
  window.addEventListener('online', () => {
    if (activeSyncUserId) {
      void saveOfflineMeta(activeSyncUserId, { lastOnlineAt: Date.now() });
    }
    lastAutoWakeAt = Date.now();
    notifySyncListeners();
    requestGlobalSyncRetry();
  });
  window.addEventListener('focus', triggerThrottledWake);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerThrottledWake();
      }
    });
  }
}

export function syncQueueStorageKey(userId: string): string {
  return `${SYNC_QUEUE_STORAGE_PREFIX}:${userId}`;
}

export function readSyncQueue(userId: string | null): QueuedSyncOp[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(syncQueueStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedSyncOp =>
        Boolean(item && typeof item.id === 'string' && item.userId === userId && typeof item.kind === 'string'),
    );
  } catch {
    return [];
  }
}

function getQueueDomain(op: QueuedSyncOp): SyncDomain {
  if (op.kind === 'study_subject' || op.kind === 'study_task' || op.kind === 'study_revision' || op.kind === 'study_goals') {
    return 'study';
  }
  if (
    op.kind === 'personal_element' ||
    op.kind === 'personal_rule' ||
    op.kind === 'personal_rule_completion' ||
    op.kind === 'personal_rule_reversal'
  ) {
    return 'rules';
  }
  if (op.kind === 'workout_plan') return 'workout';
  if (op.kind === 'rpc' && op.action === 'complete_study_session') return 'study';
  if (op.kind === 'rpc' && op.action === 'save_workout_session') return 'workout';
  return 'store';
}

export function writeSyncQueue(userId: string | null, ops: QueuedSyncOp[]): boolean {
  if (!userId || typeof window === 'undefined') return false;
  // Always mirror asynchronously to IndexedDB for durable crash/reload persistence
  void replaceUserQueueInIndexedDb(userId, ops);
  if (ops.length > 0 && typeof navigator !== 'undefined' && navigator.onLine === false) {
    void requestBackgroundSync('stryven-sync');
  }
  try {
    if (ops.length === 0) {
      window.localStorage.removeItem(syncQueueStorageKey(userId));
      void saveOfflineMeta(userId, { lastSyncedAt: Date.now() });
    } else {
      window.localStorage.setItem(syncQueueStorageKey(userId), JSON.stringify(ops));
    }
    notifySyncListeners();
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Browser storage quota exceeded';
    const affectedDomains = new Set(ops.map(getQueueDomain));
    for (const domain of affectedDomains) {
      reportDomainSync(domain, {
        status: 'storage-error',
        detail: 'Local browser storage is full. Pending changes could not be saved to the sync queue.',
        lastError: message,
        missingMigration: false,
      });
    }
    notifySyncListeners();
    return false;
  }
}

export function getRpcDedupeKey(
  action: string | undefined,
  todayKey: string | undefined,
  payload: Record<string, unknown>,
): string | null {
  if (!action) return null;
  if (action === 'daily_reset') return `daily_reset:${todayKey ?? ''}`;
  if (action === 'complete_core_task' || action === 'complete_custom_task') {
    const taskId = typeof payload.taskId === 'string' ? payload.taskId : '';
    return taskId ? `${action}:${todayKey ?? ''}:${taskId}` : null;
  }
  if (action === 'complete_study_session') {
    const localId = typeof payload.localId === 'string' ? payload.localId : '';
    return localId ? `${action}:${localId}` : null;
  }
  if (action === 'save_workout_session') {
    const meta = payload.metadata && typeof payload.metadata === 'object' ? (payload.metadata as Record<string, unknown>) : null;
    const localId = meta && typeof meta.localId === 'string' ? meta.localId : '';
    return localId ? `${action}:${localId}` : null;
  }
  if (action === 'claim_daily_challenge' && typeof payload.challengeId === 'string') {
    return `${action}:${todayKey ?? ''}:${payload.challengeId}`;
  }
  if (action === 'claim_weekly_mission' && typeof payload.missionId === 'string') {
    return `${action}:${payload.missionId}`;
  }
  if (action === 'claim_rank_reward' && typeof payload.rankId === 'string') {
    return `${action}:${payload.rankId}`;
  }
  if (action === 'claim_milestone' && typeof payload.milestoneId === 'string') {
    return `${action}:${payload.milestoneId}`;
  }
  if (action === 'claim_boss_challenge' && typeof payload.bossId === 'string') {
    return `${action}:${payload.bossId}`;
  }
  if (action === 'complete_story_mission' && typeof payload.missionId === 'string') {
    return `${action}:${payload.missionId}`;
  }
  return null;
}

export function coalesceSyncQueueOp(
  queue: ReadonlyArray<QueuedSyncOp>,
  incoming: Omit<QueuedSyncOp, 'id' | 'attempts'> & { id?: string; attempts?: number },
): QueuedSyncOp[] {
  const next = queue.map((op) => ({ ...op, payload: { ...op.payload } }));
  const opId = incoming.id ?? `${incoming.kind}-${incoming.createdAt}-${Math.random().toString(36).slice(2, 8)}`;

  if (incoming.kind === 'prefs') {
    const existingIdx = next.findIndex((item) => item.kind === 'prefs');
    if (existingIdx >= 0) {
      next[existingIdx] = {
        ...next[existingIdx],
        payload: { ...next[existingIdx].payload, ...incoming.payload },
        updatedAt: Math.max(next[existingIdx].updatedAt, incoming.updatedAt),
        lastError: incoming.lastError,
      };
      return next;
    }
  }

  if (incoming.kind === 'workout_plan' || incoming.kind === 'study_goals') {
    const existingIdx = next.findIndex((item) => item.kind === incoming.kind);
    if (existingIdx >= 0) {
      next[existingIdx] = {
        ...next[existingIdx],
        payload: { ...incoming.payload },
        updatedAt: Math.max(next[existingIdx].updatedAt, incoming.updatedAt),
        lastError: incoming.lastError,
      };
      return next;
    }
  }

  if (incoming.kind === 'rpc') {
    const dedupeKey = getRpcDedupeKey(incoming.action, incoming.todayKey, incoming.payload);
    if (dedupeKey) {
      const existingIdx = next.findIndex(
        (item) => item.kind === 'rpc' && getRpcDedupeKey(item.action, item.todayKey, item.payload) === dedupeKey,
      );
      if (existingIdx >= 0) {
        next[existingIdx] = {
          ...next[existingIdx],
          payload: { ...incoming.payload },
          updatedAt: Math.max(next[existingIdx].updatedAt, incoming.updatedAt),
          lastError: incoming.lastError,
        };
        return next;
      }
    }
  }

  if (
    (incoming.kind === 'study_subject' || incoming.kind === 'study_task' || incoming.kind === 'study_revision') &&
    incoming.entityId
  ) {
    const existingIdx = next.findIndex(
      (item) => item.kind === incoming.kind && item.entityId === incoming.entityId,
    );
    if (existingIdx >= 0) {
      const existing = next[existingIdx];
      if (existing.op === 'create' && incoming.op === 'delete') {
        next.splice(existingIdx, 1);
        return next;
      }
      if (existing.op === 'create' && incoming.op === 'update') {
        next[existingIdx] = {
          ...existing,
          payload: { ...existing.payload, ...incoming.payload },
          updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
          lastError: incoming.lastError,
        };
        return next;
      }
      next[existingIdx] = {
        ...existing,
        op: incoming.op ?? existing.op,
        payload: { ...existing.payload, ...incoming.payload },
        updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
        lastError: incoming.lastError,
      };
      return next;
    }
  }

  // Personal Code elements & rules coalesce by entityId (latest metadata wins)
  if ((incoming.kind === 'personal_element' || incoming.kind === 'personal_rule') && incoming.entityId) {
    const existingIdx = next.findIndex(
      (item) => item.kind === incoming.kind && item.entityId === incoming.entityId,
    );
    if (existingIdx >= 0) {
      const existing = next[existingIdx];
      next[existingIdx] = {
        ...existing,
        op: existing.op === 'create' ? 'create' : incoming.op ?? existing.op,
        payload: { ...existing.payload, ...incoming.payload },
        updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
        lastError: incoming.lastError,
      };
      return next;
    }
  }

  // Personal Code completions deduplicate STRICTLY by idempotencyKey (entityId) — never by ruleId or date!
  if (incoming.kind === 'personal_rule_completion' && incoming.entityId) {
    const existingIdx = next.findIndex(
      (item) => item.kind === 'personal_rule_completion' && item.entityId === incoming.entityId,
    );
    if (existingIdx >= 0) {
      return next;
    }
  }

  // Personal Code reversals deduplicate by completionId (entityId)
  if (incoming.kind === 'personal_rule_reversal' && incoming.entityId) {
    const existingIdx = next.findIndex(
      (item) => item.kind === 'personal_rule_reversal' && item.entityId === incoming.entityId,
    );
    if (existingIdx >= 0) {
      return next;
    }
  }

  next.push({
    id: opId,
    userId: incoming.userId,
    kind: incoming.kind,
    action: incoming.action,
    todayKey: incoming.todayKey,
    entityId: incoming.entityId,
    op: incoming.op,
    payload: { ...incoming.payload },
    createdAt: incoming.createdAt,
    updatedAt: incoming.updatedAt,
    attempts: incoming.attempts ?? 0,
    lastError: incoming.lastError,
  });
  return next;
}

export interface EnqueueSyncOpResult {
  queue: QueuedSyncOp[];
  written: boolean;
  opId: string | null;
}

export function enqueueSyncOpRecord(
  userId: string | null,
  incoming: Omit<QueuedSyncOp, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'attempts'> & {
    id?: string;
    createdAt?: number;
    updatedAt?: number;
  },
): EnqueueSyncOpResult {
  if (!userId) return { queue: [], written: false, opId: null };
  const now = Date.now();
  const current = readSyncQueue(userId);
  const generatedId =
    incoming.id ?? `${incoming.kind}-${incoming.createdAt ?? now}-${Math.random().toString(36).slice(2, 8)}`;
  const next = coalesceSyncQueueOp(current, {
    ...incoming,
    id: generatedId,
    userId,
    createdAt: incoming.createdAt ?? now,
    updatedAt: incoming.updatedAt ?? now,
  });
  const written = writeSyncQueue(userId, next);
  let resolvedOpId: string | null = generatedId;
  if (incoming.kind === 'rpc') {
    const dedupeKey = getRpcDedupeKey(incoming.action, incoming.todayKey, incoming.payload);
    if (dedupeKey) {
      const matched = next.find(
        (item) => item.kind === 'rpc' && getRpcDedupeKey(item.action, item.todayKey, item.payload) === dedupeKey,
      );
      if (matched) resolvedOpId = matched.id;
    }
  }
  return { queue: next, written, opId: resolvedOpId };
}

export function enqueueSyncOp(
  userId: string | null,
  incoming: Omit<QueuedSyncOp, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'attempts'> & {
    id?: string;
    createdAt?: number;
    updatedAt?: number;
  },
): QueuedSyncOp[] {
  return enqueueSyncOpRecord(userId, incoming).queue;
}

export function removeSyncOp(userId: string | null, opId: string): QueuedSyncOp[] {
  if (!userId) return [];
  const next = readSyncQueue(userId).filter((op) => op.id !== opId);
  writeSyncQueue(userId, next);
  return next;
}

export function removeSyncOpsByKind(
  userId: string | null,
  kind: QueuedSyncOpKind,
  entityId?: string,
): QueuedSyncOp[] {
  if (!userId) return [];
  const next = readSyncQueue(userId).filter((op) => {
    if (op.kind !== kind) return true;
    if (entityId !== undefined) return op.entityId !== entityId;
    return false;
  });
  writeSyncQueue(userId, next);
  return next;
}

export function stripSentPrefKeys(
  queue: ReadonlyArray<QueuedSyncOp>,
  sentKeys: ReadonlyArray<string>,
): QueuedSyncOp[] {
  const sentSet = new Set(sentKeys);
  const next: QueuedSyncOp[] = [];
  for (const op of queue) {
    if (op.kind !== 'prefs') {
      next.push(op);
      continue;
    }
    const remainingEntries = Object.entries(op.payload).filter(([key]) => !sentSet.has(key));
    if (remainingEntries.length > 0) {
      next.push({
        ...op,
        payload: Object.fromEntries(remainingEntries),
      });
    }
  }
  return next;
}

export function consumePrefQueueKeys(
  userId: string | null,
  sentKeys: ReadonlyArray<string>,
): QueuedSyncOp[] {
  if (!userId) return [];
  const next = stripSentPrefKeys(readSyncQueue(userId), sentKeys);
  writeSyncQueue(userId, next);
  return next;
}

export const MAX_SYNC_RETRY_ATTEMPTS = 6;
export const BASE_SYNC_BACKOFF_MS = 1_000;
export const MAX_SYNC_BACKOFF_MS = 30_000;

export type SyncErrorKind = 'network' | 'schema' | 'permanent' | 'transient';

export function computeBackoffDelayMs(attempts: number, randomFactor = Math.random()): number {
  const safeAttempt = Math.max(0, Math.floor(attempts));
  const raw = Math.min(MAX_SYNC_BACKOFF_MS, BASE_SYNC_BACKOFF_MS * Math.pow(2, safeAttempt));
  const clampedRandom = Math.min(1, Math.max(0, Number.isFinite(randomFactor) ? randomFactor : 0.5));
  // Apply ±20% jitter while honoring MAX_SYNC_BACKOFF_MS ceiling
  const jittered = raw * (0.8 + clampedRandom * 0.4);
  return Math.round(Math.min(MAX_SYNC_BACKOFF_MS, Math.max(BASE_SYNC_BACKOFF_MS * 0.8, jittered)));
}

export function classifySyncError(error: unknown): SyncErrorKind {
  if (isNetworkSyncError(error)) return 'network';
  const code = typeof error === 'object' && error !== null ? String((error as { code?: unknown }).code ?? '') : '';
  const message =
    typeof error === 'string'
      ? error.toLowerCase()
      : `${(error as { message?: string })?.message ?? ''} ${(error as { details?: string })?.details ?? ''}`.toLowerCase();

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    message.includes('schema cache') ||
    message.includes('does not exist')
  ) {
    return 'schema';
  }
  if (
    code === '42501' ||
    code === '22P02' ||
    code === '22023' ||
    code === '23505' ||
    code === '23503' ||
    code === '23514' ||
    code === 'P0002' ||
    message.includes('row-level security') ||
    message.includes('permission denied') ||
    message.includes('access denied') ||
    message.includes('invalid input syntax')
  ) {
    return 'permanent';
  }
  return 'transient';
}

export function isOpReadyForRetry(op: Pick<QueuedSyncOp, 'nextRetryAt' | 'permanent'>, nowMs = Date.now()): boolean {
  if (op.permanent) return false;
  if (typeof op.nextRetryAt !== 'number' || !Number.isFinite(op.nextRetryAt)) return true;
  return nowMs >= op.nextRetryAt;
}

export function markSyncOpFailure(
  userId: string | null,
  opId: string,
  errorMessage: string,
  error?: unknown,
): QueuedSyncOp[] {
  if (!userId) return [];
  const kind = classifySyncError(error ?? errorMessage);
  const now = Date.now();
  const next = readSyncQueue(userId).map((op) => {
    if (op.id !== opId) return op;
    const nextAttempts = op.attempts + 1;
    const isPermanent = kind === 'permanent' || nextAttempts >= MAX_SYNC_RETRY_ATTEMPTS;
    const delayMs = computeBackoffDelayMs(nextAttempts - 1);
    return {
      ...op,
      attempts: nextAttempts,
      lastError: errorMessage,
      updatedAt: now,
      permanent: isPermanent ? true : undefined,
      nextRetryAt: isPermanent ? undefined : now + delayMs,
    };
  });
  writeSyncQueue(userId, next);
  return next;
}

export function resolveLwwTimestamp(
  localUpdatedAtMs: number | null | undefined,
  remoteUpdatedAt: string | number | null | undefined,
): 'local' | 'remote' | 'equal' {
  const localTs = Number.isFinite(localUpdatedAtMs) ? Math.max(0, Number(localUpdatedAtMs)) : 0;
  let remoteTs = 0;
  if (typeof remoteUpdatedAt === 'number' && Number.isFinite(remoteUpdatedAt)) {
    remoteTs = Math.max(0, remoteUpdatedAt);
  } else if (typeof remoteUpdatedAt === 'string' && remoteUpdatedAt.trim()) {
    const parsed = Date.parse(remoteUpdatedAt);
    if (Number.isFinite(parsed)) remoteTs = Math.max(0, parsed);
  }

  if (remoteTs === 0 && localTs === 0) return 'equal';
  if (Math.abs(remoteTs - localTs) < 500) return 'equal';
  return remoteTs > localTs ? 'remote' : 'local';
}

export function hasPendingRpcOps(queue: ReadonlyArray<QueuedSyncOp>): boolean {
  return queue.some((op) => op.kind === 'rpc');
}

export function hasPendingPrefOps(queue: ReadonlyArray<QueuedSyncOp>): boolean {
  return queue.some((op) => op.kind === 'prefs');
}

export function shouldPreserveLocalProgressionSnapshot(
  queue: ReadonlyArray<QueuedSyncOp>,
  localResetDate: string | null | undefined,
  serverResetDate: string | null | undefined,
): boolean {
  if (!hasPendingRpcOps(queue)) return false;
  if (!serverResetDate) return true;
  if (!localResetDate) return false;
  return localResetDate >= serverResetDate;
}

export function isNetworkSyncError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!error) return false;
  const text =
    typeof error === 'string'
      ? error.toLowerCase()
      : `${(error as { message?: string }).message ?? ''} ${(error as { details?: string }).details ?? ''}`.toLowerCase();
  return (
    text.includes('failed to fetch') ||
    text.includes('networkerror') ||
    text.includes('network request failed') ||
    text.includes('load failed') ||
    text.includes('err_internet_disconnected') ||
    text.includes('fetch') && text.includes('error')
  );
}

export function readPrefLocalUpdatedAt(userId: string | null): number {
  if (!userId || typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`${SYNC_PREF_META_PREFIX}:${userId}`);
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writePrefLocalUpdatedAt(userId: string | null, timestampMs = Date.now()): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${SYNC_PREF_META_PREFIX}:${userId}`, String(Math.floor(timestampMs)));
  } catch {
    /* ignore */
  }
}

export function getCombinedSyncSnapshot(userId: string | null = activeSyncUserId): SyncSnapshot {
  const queue = readSyncQueue(userId);
  const pendingCount = queue.length;
  const list = Object.values(domainStates);
  const missingMigration = list.some((d) => d.missingMigration);
  const errors = list.map((d) => d.lastError).filter((e): e is string => Boolean(e));
  const lastError = errors[0] ?? queue.find((op) => op.lastError)?.lastError ?? null;
  const lastSyncedTimestamps = list
    .map((d) => d.lastSyncedAt)
    .filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  const lastSyncedAt = lastSyncedTimestamps.length > 0 ? Math.max(...lastSyncedTimestamps) : null;

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  let status: SyncStateStatus = lastSyncedAt !== null ? 'saved' : 'local';
  let detail = lastSyncedAt !== null ? 'Cloud synced' : 'Saved locally · not yet cloud-synced';

  if (list.some((d) => d.status === 'storage-error')) {
    status = 'storage-error';
    detail = lastError || 'Local browser storage error';
  } else if (offline) {
    status = 'offline';
    detail = pendingCount > 0 ? `Offline · ${pendingCount} queued` : 'Offline · changes will queue';
  } else if (list.some((d) => d.status === 'syncing')) {
    status = 'syncing';
    detail = pendingCount > 0 ? `Syncing ${pendingCount} change${pendingCount === 1 ? '' : 's'}…` : 'Syncing…';
  } else if (list.some((d) => d.status === 'error') || missingMigration) {
    status = 'error';
    detail = missingMigration
      ? `Database migration required${pendingCount > 0 ? ` · ${pendingCount} queued` : ''}`
      : lastError || `Sync failed${pendingCount > 0 ? ` · ${pendingCount} queued` : ''}`;
  } else if (pendingCount > 0 || list.some((d) => d.status === 'pending')) {
    status = 'pending';
    detail = `${pendingCount || 1} pending change${pendingCount === 1 ? '' : 's'}`;
  } else if (lastSyncedAt === null || list.some((d) => d.status === 'local')) {
    status = 'local';
    detail = 'Local saved · not yet cloud-synced';
  }

  return {
    status,
    detail,
    pendingCount,
    lastSyncedAt,
    lastError,
    missingMigration,
    domains: {
      store: { ...domainStates.store },
      workout: { ...domainStates.workout },
      study: { ...domainStates.study },
      rules: { ...domainStates.rules },
    },
  };
}
