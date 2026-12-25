import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coalesceSyncQueueOp,
  enqueueSyncOpRecord,
  getRpcDedupeKey,
  readSyncQueue,
  removeSyncOp,
  writeSyncQueue,
  getCombinedSyncSnapshot,
  hasPendingPrefOps,
  hasPendingRpcOps,
  isNetworkSyncError,
  reportDomainSync,
  resolveLwwTimestamp,
  setActiveSyncUser,
  shouldPreserveLocalProgressionSnapshot,
  stripSentPrefKeys,
  BASE_SYNC_BACKOFF_MS,
  MAX_SYNC_BACKOFF_MS,
  MAX_SYNC_RETRY_ATTEMPTS,
  classifySyncError,
  computeBackoffDelayMs,
  isOpReadyForRetry,
  markSyncOpFailure,
  type QueuedSyncOp,
} from './sync';

test('coalesceSyncQueueOp merges sequential preference patches into one last-write-wins patch', () => {
  const base: QueuedSyncOp[] = [];
  const q1 = coalesceSyncQueueOp(base, {
    userId: 'user-a',
    kind: 'prefs',
    payload: { theme: 'forge', soundEnabled: false },
    createdAt: 1000,
    updatedAt: 1000,
  });
  const q2 = coalesceSyncQueueOp(q1, {
    userId: 'user-a',
    kind: 'prefs',
    payload: { theme: 'titan' },
    createdAt: 2000,
    updatedAt: 2000,
  });

  assert.equal(q2.length, 1);
  assert.deepEqual(q2[0].payload, { theme: 'titan', soundEnabled: false });
  assert.equal(q2[0].updatedAt, 2000);
});

test('coalesceSyncQueueOp collapses entity lifecycle (create+update, create+delete) cleanly', () => {
  let queue: QueuedSyncOp[] = [];
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'study_task',
    entityId: 'task-1',
    op: 'create',
    payload: { title: 'Chapter 1', priority: 'high' },
    createdAt: 1000,
    updatedAt: 1000,
  });
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'study_task',
    entityId: 'task-1',
    op: 'update',
    payload: { title: 'Chapter 1 & 2' },
    createdAt: 1200,
    updatedAt: 1200,
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].op, 'create');
  assert.equal(queue[0].payload.title, 'Chapter 1 & 2');

  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'study_task',
    entityId: 'task-1',
    op: 'delete',
    payload: {},
    createdAt: 1400,
    updatedAt: 1400,
  });
  assert.equal(queue.length, 0);
});

test('coalesceSyncQueueOp deduplicates identical idempotent RPC actions', () => {
  let queue: QueuedSyncOp[] = [];
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'rpc',
    action: 'complete_core_task',
    todayKey: '2026-12-08',
    payload: { taskId: 'train' },
    createdAt: 1000,
    updatedAt: 1000,
  });
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'rpc',
    action: 'complete_core_task',
    todayKey: '2026-12-08',
    payload: { taskId: 'train' },
    createdAt: 2000,
    updatedAt: 2000,
  });

  assert.equal(queue.length, 1);
});

test('resolveLwwTimestamp picks newer timestamp across ISO and epoch inputs', () => {
  assert.equal(resolveLwwTimestamp(1000, '2026-12-08T10:00:00.000Z'), 'remote');
  assert.equal(resolveLwwTimestamp(Date.parse('2026-12-08T12:00:00.000Z'), '2026-12-08T10:00:00.000Z'), 'local');
  assert.equal(resolveLwwTimestamp(5000, 5100), 'equal');
});

test('getCombinedSyncSnapshot never falsely reports saved when a domain fails or awaits migration', () => {
  setActiveSyncUser('user-a');
  reportDomainSync('store', { status: 'saved', lastError: null, missingMigration: false, lastSyncedAt: 5000 });
  reportDomainSync('workout', { status: 'saved', lastError: null, missingMigration: false, lastSyncedAt: 6000 });
  reportDomainSync('study', {
    status: 'error',
    lastError: 'Missing Study tables',
    missingMigration: true,
    lastSyncedAt: null,
  });

  const snap = getCombinedSyncSnapshot('user-a');
  assert.equal(snap.status, 'error');
  assert.equal(snap.missingMigration, true);
  assert.match(snap.detail, /migration/i);

  setActiveSyncUser(null);
});

test('coalesceSyncQueueOp merges privacy preferences and deduplicates complete_study_session RPC by localId', () => {
  let queue: QueuedSyncOp[] = [];
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'prefs',
    payload: { theme: 'eclipse' },
    createdAt: 1000,
    updatedAt: 1000,
  });
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'prefs',
    payload: { privacy: { showOnLeaderboard: false } },
    createdAt: 2000,
    updatedAt: 2000,
  });

  assert.equal(queue.length, 1);
  assert.deepEqual(queue[0].payload, {
    theme: 'eclipse',
    privacy: { showOnLeaderboard: false },
  });

  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'rpc',
    action: 'complete_study_session',
    todayKey: '2026-12-09',
    payload: { localId: 'study-abc', durationSeconds: 900 },
    createdAt: 3000,
    updatedAt: 3000,
  });
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'rpc',
    action: 'complete_study_session',
    todayKey: '2026-12-09',
    payload: { localId: 'study-abc', durationSeconds: 900 },
    createdAt: 4000,
    updatedAt: 4000,
  });
  assert.equal(queue.length, 2);
});

test('hasPendingRpcOps and shouldPreserveLocalProgressionSnapshot protect optimistic same-day progress', () => {
  const prefOnlyQueue: QueuedSyncOp[] = [
    {
      id: 'p-1',
      userId: 'user-a',
      kind: 'prefs',
      payload: { theme: 'eclipse' },
      createdAt: 1000,
      updatedAt: 1000,
      attempts: 0,
    },
  ];
  assert.equal(hasPendingRpcOps(prefOnlyQueue), false);
  assert.equal(shouldPreserveLocalProgressionSnapshot(prefOnlyQueue, '2026-12-11', '2026-12-11'), false);

  const rpcQueue: QueuedSyncOp[] = [
    ...prefOnlyQueue,
    {
      id: 'r-1',
      userId: 'user-a',
      kind: 'rpc',
      action: 'complete_core_task',
      todayKey: '2026-12-11',
      payload: { taskId: 'train' },
      createdAt: 1500,
      updatedAt: 1500,
      attempts: 0,
    },
  ];
  assert.equal(hasPendingRpcOps(rpcQueue), true);
  assert.equal(shouldPreserveLocalProgressionSnapshot(rpcQueue, '2026-12-11', '2026-12-11'), true);
  assert.equal(shouldPreserveLocalProgressionSnapshot(rpcQueue, '2026-12-11', null), true);
  // If another device already advanced to a newer calendar day, server reset takes precedence
  assert.equal(shouldPreserveLocalProgressionSnapshot(rpcQueue, '2026-12-10', '2026-12-11'), false);
});

test('isNetworkSyncError detects Supabase fetch/network error shapes reliably', () => {
  assert.equal(isNetworkSyncError(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkSyncError({ message: 'TypeError: NetworkError when attempting to fetch resource.' }), true);
  assert.equal(isNetworkSyncError({ message: 'Load failed', details: '' }), true);
  assert.equal(isNetworkSyncError({ message: 'duplicate key value violates unique constraint' }), false);
  assert.equal(isNetworkSyncError(null), false);
});

test('stripSentPrefKeys removes only acknowledged pref keys while keeping un-flushed keys and non-pref ops', () => {
  const queue: QueuedSyncOp[] = [
    {
      id: 'p-1',
      userId: 'user-a',
      kind: 'prefs',
      payload: { username: 'SungJinWoo', avatar: '👑', theme: 'forge' },
      createdAt: 1000,
      updatedAt: 1500,
      attempts: 0,
    },
    {
      id: 'r-1',
      userId: 'user-a',
      kind: 'rpc',
      action: 'complete_core_task',
      todayKey: '2026-12-11',
      payload: { taskId: 'train' },
      createdAt: 1600,
      updatedAt: 1600,
      attempts: 0,
    },
  ];

  const afterUsernameOnly = stripSentPrefKeys(queue, ['username']);
  assert.equal(afterUsernameOnly.length, 2);
  assert.equal(hasPendingPrefOps(afterUsernameOnly), true);
  assert.deepEqual(afterUsernameOnly[0].payload, { avatar: '👑', theme: 'forge' });

  const afterRemaining = stripSentPrefKeys(afterUsernameOnly, ['avatar', 'theme']);
  assert.equal(afterRemaining.length, 1);
  assert.equal(hasPendingPrefOps(afterRemaining), false);
  assert.equal(afterRemaining[0].kind, 'rpc');
});



test('writeSyncQueue preserves more than 200 pending operations without silently truncating them', () => {
  const originalWindow = globalThis.window;
  const storage = new Map<string, string>();
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value); },
      removeItem: (key: string) => { storage.delete(key); },
    },
  } as unknown as Window;

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: fakeWindow,
  });

  try {
    const operations: QueuedSyncOp[] = Array.from({ length: 250 }, (_, index) => ({
      id: `rpc-${index}`,
      userId: 'user-queue-test',
      kind: 'rpc',
      action: 'complete_core_task',
      todayKey: '2026-12-14',
      payload: { taskId: `task-${index}` },
      createdAt: 1000 + index,
      updatedAt: 1000 + index,
      attempts: 0,
    }));

    assert.equal(writeSyncQueue('user-queue-test', operations), true);
    assert.equal(readSyncQueue('user-queue-test').length, 250);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});


test('writeSyncQueue reports a domain error instead of silently losing changes when browser storage is full', () => {
  const originalWindow = globalThis.window;
  const fakeWindow = {
    localStorage: {
      getItem: (_key: string) => null,
      setItem: (_key: string, _value: string) => { throw new Error('QuotaExceededError'); },
      removeItem: (_key: string) => undefined,
    },
  } as unknown as Window;

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: fakeWindow,
  });
  setActiveSyncUser('user-quota-test');

  try {
    const operation: QueuedSyncOp = {
      id: 'study-task-1',
      userId: 'user-quota-test',
      kind: 'study_task',
      entityId: 'task-1',
      op: 'create',
      payload: { title: 'Revision' },
      createdAt: 1000,
      updatedAt: 1000,
      attempts: 0,
    };

    assert.equal(writeSyncQueue('user-quota-test', [operation]), false);
    const snapshot = getCombinedSyncSnapshot('user-quota-test');
    assert.equal(snapshot.status, 'storage-error');
    assert.equal(snapshot.domains.study.status, 'storage-error');
    assert.match(snapshot.domains.study.detail, /storage is full/i);
  } finally {
    setActiveSyncUser(null);
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('enqueueSyncOpRecord keeps two distinct same-day quests separate and removes only the targeted op', () => {
  const originalWindow = globalThis.window;
  const storage = new Map<string, string>();
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    },
  } as unknown as Window;

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: fakeWindow,
  });

  try {
    const first = enqueueSyncOpRecord('user-multi', {
      kind: 'rpc',
      action: 'complete_core_task',
      todayKey: '2026-12-16',
      payload: { taskId: 'sleep' },
    });
    const second = enqueueSyncOpRecord('user-multi', {
      kind: 'rpc',
      action: 'complete_core_task',
      todayKey: '2026-12-16',
      payload: { taskId: 'train' },
    });

    assert.equal(first.written, true);
    assert.equal(second.written, true);
    assert.ok(first.opId && second.opId && first.opId !== second.opId);
    assert.notEqual(
      getRpcDedupeKey('complete_core_task', '2026-12-16', { taskId: 'sleep' }),
      getRpcDedupeKey('complete_core_task', '2026-12-16', { taskId: 'train' }),
    );
    assert.equal(readSyncQueue('user-multi').length, 2);

    const afterRemoveFirst = removeSyncOp('user-multi', first.opId);
    assert.equal(afterRemoveFirst.length, 1);
    assert.equal(afterRemoveFirst[0].id, second.opId);
    assert.equal(afterRemoveFirst[0].payload.taskId, 'train');
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('computeBackoffDelayMs applies bounded exponential backoff with jitter', () => {
  const low0 = computeBackoffDelayMs(0, 0);
  const high0 = computeBackoffDelayMs(0, 1);
  assert.equal(low0, Math.round(BASE_SYNC_BACKOFF_MS * 0.8));
  assert.equal(high0, Math.round(BASE_SYNC_BACKOFF_MS * 1.2));

  const mid2 = computeBackoffDelayMs(2, 0.5); // 1000 * 4 = 4000
  assert.equal(mid2, 4000);

  const capped = computeBackoffDelayMs(20, 1);
  assert.equal(capped, MAX_SYNC_BACKOFF_MS);
});

test('classifySyncError separates network, schema, permanent, and transient errors accurately', () => {
  assert.equal(classifySyncError({ message: 'Failed to fetch' }), 'network');
  assert.equal(classifySyncError({ code: 'PGRST205', message: 'table not in schema cache' }), 'schema');
  assert.equal(classifySyncError({ code: '42501', message: 'permission denied' }), 'permanent');
  assert.equal(classifySyncError({ code: '22023', message: 'invalid parameter' }), 'permanent');
  assert.equal(classifySyncError({ code: '503', message: 'Service Unavailable' }), 'transient');
});

test('isOpReadyForRetry and markSyncOpFailure schedule backoff and halt permanent failures without deleting ops', () => {
  const originalWindow = globalThis.window;
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => { storage.set(key, value); },
        removeItem: (key: string) => { storage.delete(key); },
      },
    } as unknown as Window,
  });

  try {
    const baseOp: QueuedSyncOp = {
      id: 'op-backoff-1',
      userId: 'user-backoff',
      kind: 'personal_rule',
      entityId: 'r1',
      op: 'create',
      payload: { title: 'Test rule' },
      createdAt: 1000,
      updatedAt: 1000,
      attempts: 0,
    };
    assert.equal(isOpReadyForRetry(baseOp, 2000), true);
    writeSyncQueue('user-backoff', [baseOp]);

    const afterTransient = markSyncOpFailure('user-backoff', 'op-backoff-1', '503 Service Unavailable', { code: '503' });
    assert.equal(afterTransient.length, 1);
    assert.equal(afterTransient[0].attempts, 1);
    assert.equal(afterTransient[0].permanent, undefined);
    assert.ok(typeof afterTransient[0].nextRetryAt === 'number');
    assert.equal(isOpReadyForRetry(afterTransient[0], Date.now() - 10), false);
    assert.equal(isOpReadyForRetry(afterTransient[0], (afterTransient[0].nextRetryAt ?? 0) + 1), true);

    const afterPermanent = markSyncOpFailure('user-backoff', 'op-backoff-1', 'Access denied', { code: '42501' });
    assert.equal(afterPermanent.length, 1);
    assert.equal(afterPermanent[0].permanent, true);
    assert.equal(isOpReadyForRetry(afterPermanent[0], Date.now() + 9999999), false);

    // Exhausted retry ceiling also marks permanent instead of infinite rapid retries
    writeSyncQueue('user-backoff', [{ ...baseOp, attempts: MAX_SYNC_RETRY_ATTEMPTS - 1 }]);
    const afterCap = markSyncOpFailure('user-backoff', 'op-backoff-1', 'Timeout', { code: '504' });
    assert.equal(afterCap[0].permanent, true);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('getCombinedSyncSnapshot reports local when unconfirmed or local-only and never falsely shows saved', () => {
  setActiveSyncUser('user-local-honesty');
  reportDomainSync('store', { status: 'local', lastError: null, missingMigration: false, lastSyncedAt: null });
  reportDomainSync('workout', { status: 'local', lastError: null, missingMigration: false, lastSyncedAt: null });
  reportDomainSync('study', { status: 'local', lastError: null, missingMigration: false, lastSyncedAt: null });
  reportDomainSync('rules', { status: 'local', lastError: null, missingMigration: false, lastSyncedAt: null });

  const localSnap = getCombinedSyncSnapshot('user-local-honesty');
  assert.equal(localSnap.status, 'local');
  assert.equal(localSnap.lastSyncedAt, null);

  reportDomainSync('store', { status: 'saved', lastError: null, missingMigration: false, lastSyncedAt: 1000 });
  reportDomainSync('workout', { status: 'saved', lastError: null, missingMigration: false, lastSyncedAt: 1000 });
  reportDomainSync('study', { status: 'saved', lastError: null, missingMigration: false, lastSyncedAt: 1000 });
  reportDomainSync('rules', { status: 'local', lastError: null, missingMigration: false, lastSyncedAt: null });

  const mixedSnap = getCombinedSyncSnapshot('user-local-honesty');
  assert.equal(mixedSnap.status, 'local');

  setActiveSyncUser(null);
});
