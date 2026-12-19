/**
 * STRYVEN Offline-First IndexedDB Layer (`stryven-offline-v1`)
 *
 * Design guarantees:
 * - Zero passwords, refresh tokens, or Supabase auth secrets are ever stored here.
 * - Every snapshot and queued mutation is strictly scoped by authenticated `userId`.
 * - Works safely when IndexedDB is unavailable (Node unit tests, restricted private browsing).
 * - Never silently drops queued operations on read/write failures.
 */

export type OfflineDomain = 'store' | 'rules' | 'workout' | 'study' | 'leaderboard' | 'preferences';

export interface OfflineSnapshotRecord<T = unknown> {
  key: string; // `${userId}:${domain}`
  userId: string;
  domain: OfflineDomain;
  data: T;
  updatedAt: number;
  syncedAt: number | null;
}

export interface OfflineQueueRecord {
  id: string;
  userId: string;
  kind: string;
  action?: string;
  todayKey?: string;
  entityId?: string;
  op?: 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  lastError?: string;
}

export interface OfflineMetaRecord {
  key: string; // `${userId}:meta`
  userId: string;
  lastSyncedAt: number | null;
  lastOnlineAt: number | null;
  schemaVersion: number;
  updatedAt: number;
}

const DB_NAME = 'stryven-offline-v1';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_QUEUE = 'sync_queue';
const STORE_META = 'meta';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbSupported(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

export function buildSnapshotKey(userId: string, domain: OfflineDomain): string {
  return `${userId}:${domain}`;
}

export function buildMetaKey(userId: string): string {
  return `${userId}:meta`;
}

export function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          const snapStore = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
          snapStore.createIndex('userId', 'userId', { unique: false });
          snapStore.createIndex('domain', 'domain', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          const queueStore = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
          queueStore.createIndex('userId', 'userId', { unique: false });
          queueStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          const metaStore = db.createObjectStore(STORE_META, { keyPath: 'key' });
          metaStore.createIndex('userId', 'userId', { unique: false });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function saveOfflineSnapshot<T>(
  userId: string | null,
  domain: OfflineDomain,
  data: T,
  syncedAt: number | null = null,
): Promise<boolean> {
  if (!userId) return false;
  const db = await openOfflineDb();
  if (!db) return false;

  const record: OfflineSnapshotRecord<T> = {
    key: buildSnapshotKey(userId, domain),
    userId,
    domain,
    data,
    updatedAt: Date.now(),
    syncedAt,
  };

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadOfflineSnapshot<T>(
  userId: string | null,
  domain: OfflineDomain,
): Promise<OfflineSnapshotRecord<T> | null> {
  if (!userId) return null;
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise<OfflineSnapshotRecord<T> | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).get(buildSnapshotKey(userId, domain));
      req.onsuccess = () => {
        const record = req.result as OfflineSnapshotRecord<T> | undefined;
        // Strict account isolation guard
        if (!record || record.userId !== userId) {
          resolve(null);
          return;
        }
        resolve(record);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function replaceUserQueueInIndexedDb(
  userId: string | null,
  ops: ReadonlyArray<OfflineQueueRecord>,
): Promise<boolean> {
  if (!userId) return false;
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      const index = store.index('userId');
      const cursorReq = index.openKeyCursor(IDBKeyRange.only(userId));

      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        } else {
          for (const op of ops) {
            if (op.userId === userId) {
              store.put(op);
            }
          }
        }
      };

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function readUserQueueFromIndexedDb(userId: string | null): Promise<OfflineQueueRecord[]> {
  if (!userId) return [];
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise<OfflineQueueRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const index = tx.objectStore(STORE_QUEUE).index('userId');
      const req = index.getAll(IDBKeyRange.only(userId));
      req.onsuccess = () => {
        const rows = (req.result as OfflineQueueRecord[] | undefined) ?? [];
        resolve(
          rows
            .filter((row) => row && row.userId === userId && typeof row.id === 'string')
            .sort((a, b) => a.createdAt - b.createdAt),
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveOfflineMeta(
  userId: string | null,
  patch: Partial<Pick<OfflineMetaRecord, 'lastSyncedAt' | 'lastOnlineAt'>>,
): Promise<boolean> {
  if (!userId) return false;
  const db = await openOfflineDb();
  if (!db) return false;

  const existing = await loadOfflineMeta(userId);
  const record: OfflineMetaRecord = {
    key: buildMetaKey(userId),
    userId,
    lastSyncedAt: patch.lastSyncedAt ?? existing?.lastSyncedAt ?? null,
    lastOnlineAt: patch.lastOnlineAt ?? existing?.lastOnlineAt ?? null,
    schemaVersion: DB_VERSION,
    updatedAt: Date.now(),
  };

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadOfflineMeta(userId: string | null): Promise<OfflineMetaRecord | null> {
  if (!userId) return null;
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise<OfflineMetaRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(buildMetaKey(userId));
      req.onsuccess = () => {
        const rec = req.result as OfflineMetaRecord | undefined;
        resolve(rec && rec.userId === userId ? rec : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Purges cached read-only snapshots for a user (safe to call on explicit logout).
 * Does NOT erase pending unsynced queue items unless `includePendingQueue` is true,
 * preventing accidental permanent loss of offline user work.
 */
export async function clearUserOfflineData(
  userId: string | null,
  options: { includePendingQueue?: boolean } = {},
): Promise<boolean> {
  if (!userId) return false;
  const db = await openOfflineDb();
  if (!db) return false;

  const storeNames = options.includePendingQueue
    ? [STORE_SNAPSHOTS, STORE_META, STORE_QUEUE]
    : [STORE_SNAPSHOTS, STORE_META];

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(storeNames, 'readwrite');
      for (const name of storeNames) {
        const store = tx.objectStore(name);
        const index = store.index('userId');
        const cursorReq = index.openKeyCursor(IDBKeyRange.only(userId));
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            store.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Pure merge helper for reconciling IndexedDB queue records with localStorage queue records.
 * Deduplicates by `id` keeping the entry with the most recent `updatedAt`.
 */
export function mergeOfflineQueueRecords<T extends { id: string; userId: string; updatedAt: number; createdAt: number }>(
  userId: string,
  localList: ReadonlyArray<T>,
  idbList: ReadonlyArray<T>,
): T[] {
  const byId = new Map<string, T>();
  for (const item of idbList) {
    if (item && item.userId === userId) {
      byId.set(item.id, item);
    }
  }
  for (const item of localList) {
    if (item && item.userId === userId) {
      const existing = byId.get(item.id);
      if (!existing || item.updatedAt >= existing.updatedAt) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Requests Background Sync registration when supported by the browser.
 * Safe no-op on Safari/Firefox/older browsers (online event fallback handles replay).
 */
export async function requestBackgroundSync(tag = 'stryven-sync'): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (t: string) => Promise<void> };
    };
    if (reg?.sync && typeof reg.sync.register === 'function') {
      await reg.sync.register(tag);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
